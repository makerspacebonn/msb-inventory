import { and, eq } from "drizzle-orm"
import { db } from "@/src/db"
import { AccountTable, UserTable } from "@/src/drizzle/schema"
import { createAdminConfirmer } from "@/src/lib/adminSession"
import {
  auth,
  devLoginEnabled,
  KANIDM_ADMIN_GROUP,
  kanidmConfigured,
} from "@/src/lib/auth"
import { log } from "@/src/lib/log"

/**
 * Server only: import it dynamically inside a handler. Every admin check goes
 * through here, so admin rights end soon after Kanidm ends them (SEC-010)
 */
const isConfirmedAdmin = createAdminConfirmer({
  kanidmInUse: kanidmConfigured,
  devLogin: devLoginEnabled,
  adminGroup: KANIDM_ADMIN_GROUP,
  now: () => new Date(),
  async load(userId) {
    const [user] = await db
      .select({ role: UserTable.role })
      .from(UserTable)
      .where(eq(UserTable.id, userId))
    if (!user) return null
    const [account] = await db
      .select({ id: AccountTable.id, idToken: AccountTable.idToken })
      .from(AccountTable)
      .where(
        and(
          eq(AccountTable.userId, userId),
          eq(AccountTable.providerId, "kanidm"),
        ),
      )
    return {
      role: user.role,
      kanidm: account
        ? { accountId: account.id, idToken: account.idToken }
        : null,
    }
  },
  async refresh(userId, accountId) {
    // Stores the new tokens; the account hook in auth.ts sets the role too
    const tokens = await auth.api.refreshToken({ body: { accountId, userId } })
    return tokens.idToken ?? null
  },
  async setRole(userId, role) {
    await db.update(UserTable).set({ role }).where(eq(UserTable.id, userId))
  },
  warn: (message, fields) => log.warn(message, fields),
})

/** Who is logged in, and whether they may act as admin right now */
export async function sessionAccess(headers: Headers) {
  const session = await auth.api.getSession({ headers })
  const user = session?.user ?? null
  return {
    user,
    isLoggedIn: !!user,
    isAdmin: await isConfirmedAdmin(user),
  }
}
