import { and, eq } from "drizzle-orm"
import { db } from "@/src/db"
import { AccountTable, UserTable } from "@/src/drizzle/schema"
import { mayManageLendings } from "@/src/lib/access"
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
    const accounts = await db
      .select({
        accountId: AccountTable.id,
        idToken: AccountTable.idToken,
        updatedAt: AccountTable.updatedAt,
      })
      .from(AccountTable)
      .where(
        and(
          eq(AccountTable.userId, userId),
          eq(AccountTable.providerId, "kanidm"),
        ),
      )
    return { role: user.role, kanidmAccounts: accounts }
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
  const isAdmin = await isConfirmedAdmin(user)
  return {
    user,
    isLoggedIn: !!user,
    isAdmin,
    canManageLendings: user
      ? mayManageLendings({
          isAdmin,
          hasLendingRight: await hasLendingRight(user.id),
        })
      : false,
  }
}

/**
 * Whether a member may act as admin right now, for requests without a
 * session: AI assistants with a member's token (UX-062)
 */
export async function isAdminUser(userId: string): Promise<boolean> {
  const [user] = await db
    .select({ id: UserTable.id, role: UserTable.role })
    .from(UserTable)
    .where(eq(UserTable.id, userId))
  return isConfirmedAdmin(user)
}

/** The lending right an admin gave a user (LEND-003) */
async function hasLendingRight(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ allowed: UserTable.canManageLendings })
    .from(UserTable)
    .where(eq(UserTable.id, userId))
  return row?.allowed ?? false
}
