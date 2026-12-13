import { AppError, aiNotConfigured, notLoggedIn } from "./errors"

type Access = {
  isLoggedIn: boolean
  isAdmin?: boolean
  /** An admin whose rights wait for a new login: Kanidm's login ended */
  adminLapsed?: boolean
  canManageLendings?: boolean
}

/**
 * Access checks shared by the server function middleware and the routes'
 * beforeLoad, so both fail with the same codes and messages
 */
export function requireLogin(access: Access): void {
  if (!access.isLoggedIn) {
    throw notLoggedIn()
  }
}

/** For pages that are no use without a configured AI model */
export function requireAi({ aiAvailable }: { aiAvailable: boolean }): void {
  if (!aiAvailable) {
    throw aiNotConfigured()
  }
}

/** Why an admin can't act as one right now, and what helps */
export const ADMIN_LAPSED_MESSAGE =
  "Deine Anmeldung bei Kanidm ist abgelaufen. Melde dich neu an, dann hast du wieder Admin-Rechte."

export function requireAdmin(access: Access): void {
  requireLogin(access)
  if (access.adminLapsed) {
    throw new AppError("FORBIDDEN", ADMIN_LAPSED_MESSAGE)
  }
  if (!access.isAdmin) {
    throw new AppError("FORBIDDEN", "Dafür brauchst du Admin-Rechte.")
  }
}

/**
 * Whether someone may manage all lendings (LEND-003): admins always, and
 * those an admin gave the right
 */
export function mayManageLendings(user: {
  isAdmin: boolean
  hasLendingRight: boolean
}): boolean {
  return user.isAdmin || user.hasLendingRight
}

export function requireLendingAdmin(access: Access): void {
  requireLogin(access)
  if (!access.canManageLendings) {
    throw new AppError(
      "FORBIDDEN",
      "Dafür brauchst du das Recht, Ausleihen zu verwalten.",
    )
  }
}
