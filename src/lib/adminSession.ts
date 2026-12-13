import { adminCheck, idTokenIssuedAt, roleFromIdToken } from "./adminConfirm"
import type { Role } from "./roles"

type KanidmAccount = {
  accountId: string
  idToken: string | null
  /** Changes with every login and token refresh */
  updatedAt: Date
}

/** What the app stores about an admin's Kanidm login */
export type AdminState = {
  role: string | null
  /**
   * The member's Kanidm accounts: none with the dev login, sometimes more
   * than one, since Kanidm once changed the ids it gives members
   */
  kanidmAccounts: KanidmAccount[]
}

/** The account the member logs in with: the one used last */
function currentAccount(accounts: KanidmAccount[]): KanidmAccount | null {
  return accounts.reduce<KanidmAccount | null>(
    (newest, account) =>
      !newest || account.updatedAt > newest.updatedAt ? account : newest,
    null,
  )
}

type Deps = {
  kanidmInUse: boolean
  devLogin: boolean
  adminGroup: string
  now: () => Date
  load: (userId: string) => Promise<AdminState | null>
  /** Asks Kanidm for fresh tokens and stores them; returns the id token */
  refresh: (userId: string, accountId: string) => Promise<string | null>
  /**
   * Stores the role. `lapsed`: Kanidm didn't answer (its login ended, it
   * refused or didn't reply), so the admin rights wait for the next login;
   * not lapsed: Kanidm said which groups the member is in
   */
  setRole: (userId: string, role: Role, lapsed: boolean) => Promise<void>
  warn: (message: string, fields: Record<string, unknown>) => void
}

/** How long the app waits for Kanidm */
export const KANIDM_TIMEOUT_MS = 10_000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Kanidm took too long")), ms),
    ),
  ])
}

/**
 * Admin rights end soon after someone leaves Kanidm's admin group (SEC-010).
 * Kanidm's answer counts for a while; after that the next admin request asks
 * Kanidm again with the member's refresh token. Whoever Kanidm doesn't
 * confirm, for whatever reason, is a member again until they log in anew
 */
export function createAdminConfirmer(deps: Deps) {
  // Kanidm ends the whole login when a refresh token is used twice, so only
  // one question per member is ever on its way
  const pending = new Map<string, Promise<boolean>>()

  async function askKanidm(userId: string, accountId: string) {
    const askedAt = deps.now()
    let role: Role | null = null
    let error: unknown
    try {
      const idToken = await withTimeout(
        deps.refresh(userId, accountId),
        KANIDM_TIMEOUT_MS,
      )
      role = roleFromIdToken(idToken, deps.adminGroup, askedAt)
    } catch (err) {
      error = err
    }
    if (!role) {
      deps.warn(
        "Admin rights wait for the next login, Kanidm didn't confirm them",
        {
          userId,
          error,
        },
      )
    }
    await deps.setRole(userId, role ?? "user", role === null)
    return role === "admin"
  }

  return async function isConfirmedAdmin(
    user: { id: string; role?: string | null } | null | undefined,
  ): Promise<boolean> {
    if (user?.role !== "admin") return false
    const state = await deps.load(user.id)
    if (!state) return false
    const kanidm = currentAccount(state.kanidmAccounts)
    const check = adminCheck({
      role: state.role,
      kanidmInUse: deps.kanidmInUse,
      devLogin: deps.devLogin,
      // An unreadable token from Kanidm means: ask again
      kanidmConfirmedAt: kanidm
        ? (idTokenIssuedAt(kanidm.idToken) ?? new Date(0))
        : null,
      now: deps.now(),
    })
    if (check !== "confirm" || !kanidm) return check === "admin"

    const asking = pending.get(user.id)
    if (asking) return asking
    const answer = askKanidm(user.id, kanidm.accountId).finally(() =>
      pending.delete(user.id),
    )
    pending.set(user.id, answer)
    return answer
  }
}
