import { AppError } from "./errors"

type Access = {
  isLoggedIn: boolean
  isAdmin?: boolean
  canManageLendings?: boolean
}

/**
 * Access checks shared by the server function middleware and the routes'
 * beforeLoad, so both fail with the same codes and messages
 */
export function requireLogin(access: Access): void {
  if (!access.isLoggedIn) {
    throw new AppError("UNAUTHORIZED", "Dafür musst du angemeldet sein.")
  }
}

/** For pages that are no use without a configured AI model */
export function requireAi({ aiAvailable }: { aiAvailable: boolean }): void {
  if (!aiAvailable) {
    throw new AppError(
      "NOT_CONFIGURED",
      "Die KI-Funktionen sind nicht eingerichtet.",
    )
  }
}

export function requireAdmin(access: Access): void {
  requireLogin(access)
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
