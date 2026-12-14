import { mayManageLendings } from "@/src/lib/access"
import { createAdminConfirmer } from "@/src/lib/adminSession"
import {
  auth,
  devLoginEnabled,
  KANIDM_ADMIN_GROUP,
  kanidmConfigured,
} from "@/src/lib/auth"
import { log } from "@/src/lib/log"
import { UserRepository } from "@/src/repositories/UserRepository"

/**
 * Server only: import it dynamically inside a handler. Every admin check goes
 * through here, so admin rights end soon after Kanidm ends them (SEC-010)
 */
const isConfirmedAdmin = createAdminConfirmer({
  kanidmInUse: kanidmConfigured,
  devLogin: devLoginEnabled,
  adminGroup: KANIDM_ADMIN_GROUP,
  now: () => new Date(),
  load: (userId) => new UserRepository().findAdminCheck(userId),
  async refresh(userId, accountId) {
    // Stores the new tokens; the account hook in auth.ts sets the role too
    const tokens = await auth.api.refreshToken({ body: { accountId, userId } })
    return tokens.idToken ?? null
  },
  setRole: (userId, role, lapsed) =>
    new UserRepository().setRole(userId, role, lapsed),
  warn: (message, fields) => log.warn(message, fields),
})

/** Who is logged in, and whether they may act as admin right now */
export async function sessionAccess(headers: Headers) {
  const session = await auth.api.getSession({ headers })
  const user = session?.user ?? null
  const isAdmin = await isConfirmedAdmin(user)
  const rights = user ? await storedRights(user.id) : null
  return {
    user,
    isLoggedIn: !!user,
    isAdmin,
    adminLapsed: !isAdmin && rights?.adminLapsed === true,
    canManageLendings: rights
      ? mayManageLendings({ isAdmin, hasLendingRight: rights.hasLendingRight })
      : false,
  }
}

/**
 * Whether a member may act as admin right now, for requests without a
 * session: AI assistants with a member's token (UX-062)
 */
export async function tokenAccess(userId: string) {
  const user = await new UserRepository().findRole(userId)
  const isAdmin = await isConfirmedAdmin(user)
  const rights = user ? await storedRights(user.id) : null
  return {
    isLoggedIn: true,
    isAdmin,
    adminLapsed: !isAdmin && rights?.adminLapsed === true,
  }
}

/**
 * The lending right an admin gave a user (LEND-003), and whether their admin
 * rights wait for the next login
 */
async function storedRights(userId: string) {
  const row = await new UserRepository().findRights(userId)
  return {
    hasLendingRight: row?.hasLendingRight ?? false,
    adminLapsed: row?.lapsedAt != null,
  }
}
