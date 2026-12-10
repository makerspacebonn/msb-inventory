import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { admin, genericOAuth } from "better-auth/plugins"
import { tanstackStartCookies } from "better-auth/tanstack-start"
import { and, eq } from "drizzle-orm"
import { db } from "@/src/db"
import * as schema from "@/src/drizzle/schema"
import { roleFromIdToken } from "@/src/lib/adminConfirm"
import { mayLinkKanidm } from "@/src/lib/kanidmBinding"
import { log } from "@/src/lib/log"

// Standard OIDC claims we read from IdP profiles. The conditional-spread
// provider config below defeats better-auth's inference, so annotate explicitly.
type OidcProfile = {
  name?: string
  preferred_username?: string
  email?: string | null
  picture?: string
}

// Check if Kanidm is configured
export const kanidmConfigured = !!(
  process.env.KANIDM_CLIENT_ID &&
  process.env.KANIDM_CLIENT_SECRET &&
  process.env.KANIDM_URL
)

/**
 * One-click dev login (see devLogin.ts). Only when DEV_LOGIN=true AND
 * NODE_ENV is not production; it is the only user of email/password login.
 */
export const devLoginEnabled =
  process.env.DEV_LOGIN === "true" && process.env.NODE_ENV !== "production"

// Kanidm group whose members become app admins. Kanidm must be configured to
// emit a `groups` claim containing this value (see .env_example / CLAUDE.md).
export const KANIDM_ADMIN_GROUP = process.env.KANIDM_ADMIN_GROUP || "zeug-admin"

// Sync a user's role from their Kanidm group membership. Fires from the account
// create/update hooks, which receive the full account row (userId, providerId,
// idToken) on first link, every login and every token refresh (SEC-010, see
// adminSession.ts). Kanidm is authoritative: members of KANIDM_ADMIN_GROUP get
// "admin", everyone else is reset to "user". A token Kanidm didn't issue just
// now is ignored, so a refresh that kept the old token changes nothing. Wrapped
// so a role-sync failure can never break the login itself (it runs post-commit).
async function syncKanidmRole(account: {
  providerId?: string
  userId?: string
  idToken?: string | null
}): Promise<void> {
  if (account.providerId !== "kanidm" || !account.userId) return
  try {
    const role = roleFromIdToken(
      account.idToken,
      KANIDM_ADMIN_GROUP,
      new Date(),
    )
    // Not which groups: they say a lot about a person
    log.debug("Role set from Kanidm's groups", { known: role !== null })
    if (!role) return

    await db
      .update(schema.UserTable)
      .set({ role })
      .where(eq(schema.UserTable.id, account.userId))
  } catch (err) {
    log.error("Setting the role from Kanidm's groups failed", { error: err })
  }
}

// SEC-011: a Kanidm identity better-auth matched by email is linked only to an
// account without another Kanidm identity (kanidmBinding.ts). Returning false
// stops the link; the login ends with `unable_to_link_account`.
async function allowKanidmLink(account: {
  providerId: string
  accountId: string
  userId: string
}): Promise<boolean> {
  if (account.providerId !== "kanidm") return true
  const linked = await db
    .select({ accountId: schema.AccountTable.accountId })
    .from(schema.AccountTable)
    .where(
      and(
        eq(schema.AccountTable.userId, account.userId),
        eq(schema.AccountTable.providerId, "kanidm"),
      ),
    )
  const allowed = mayLinkKanidm(
    account.accountId,
    linked.map((row) => row.accountId),
  )
  if (!allowed) {
    log.warn("Kanidm login refused: account has another Kanidm identity", {
      userId: account.userId,
    })
  }
  return allowed
}

export const auth = betterAuth({
  logger: {
    // What comes with the message can contain account data
    log: (level, message, ...details) =>
      log[level](`better-auth: ${message}`, {
        error: details.find((detail) => detail instanceof Error),
      }),
  },
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: schema.UserTable,
      session: schema.SessionTable,
      account: schema.AccountTable,
      verification: schema.VerificationTable,
    },
  }),
  account: {
    accountLinking: {
      enabled: true,
      trustedProviders: ["kanidm"], // Trust IdP email verification
      // Allow linking a trusted IdP account to an existing local user even when
      // that local user's email was never verified (e.g. earlier password
      // signups). Without this, better-auth returns account_not_linked.
      // Safe only because email/password login is off outside dev login:
      // whoever created such a local user can't log in with its password.
      requireLocalEmailVerified: false,
    },
  },
  // Map Kanidm group membership -> app role on every login.
  databaseHooks: {
    account: {
      create: {
        async before(account) {
          if (!(await allowKanidmLink(account))) return false
        },
        async after(account) {
          await syncKanidmRole(account)
        },
      },
      update: {
        async after(account) {
          await syncKanidmRole(account)
        },
      },
    },
  },
  // Login is through Kanidm only. Email/password exists just for the dev
  // login, which creates its accounts itself, so nobody can sign up
  emailAndPassword: {
    enabled: devLoginEnabled,
    disableSignUp: true,
    requireEmailVerification: false,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes
    },
  },
  trustedOrigins: (request) => {
    const configured = process.env.BETTER_AUTH_URL
      ? [process.env.BETTER_AUTH_URL]
      : ["http://localhost:3000"]
    // In development the app is also opened via the machine's network
    // address, e.g. from a phone. Requests from the page to its own address
    // are same-origin, so that address is trusted too.
    if (process.env.NODE_ENV !== "production" && request) {
      return [...configured, new URL(request.url).origin]
    }
    return configured
  },
  plugins: [
    admin(),
    // Kanidm OAuth, only when configured
    ...(kanidmConfigured
      ? [
          genericOAuth({
            config: [
              {
                providerId: "kanidm",
                clientId: process.env.KANIDM_CLIENT_ID ?? "",
                clientSecret: process.env.KANIDM_CLIENT_SECRET ?? "",
                // Kanidm OIDC discovery lives under /oauth2/openid/<client-id>/
                discoveryUrl: `${process.env.KANIDM_URL}/oauth2/openid/${process.env.KANIDM_CLIENT_ID}/.well-known/openid-configuration`,
                // Kanidm emits the group claim via a claim-map (not a custom
                // scope), so only standard scopes are requested here.
                scopes: ["openid", "email", "profile"],
                // Kanidm requires PKCE by default
                pkce: true,
                mapProfileToUser: (profile: OidcProfile) => ({
                  name: profile.name || profile.preferred_username,
                  // Kanidm always returns a real, verified email
                  email: profile.email,
                  image: profile.picture,
                }),
                overrideUserInfo: true,
              },
            ],
          }),
        ]
      : []),
    // tanstackStartCookies MUST be last - required for TanStack Start cookie handling
    tanstackStartCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
