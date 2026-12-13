import { createMiddleware } from "@tanstack/react-start"
import {
  requireAdmin,
  requireLendingAdmin,
  requireLogin,
} from "@/src/lib/access"
import { notLoggedIn } from "@/src/lib/errors"

/**
 * Auth middleware that provides isLoggedIn and userId context to server functions.
 * Uses better-auth session validation; admin rights are confirmed with
 * Kanidm (sessionAccess.ts).
 * This middleware does NOT block requests - it only provides auth state.
 * Use authGuardMiddleware for protected routes that require authentication.
 *
 * Note: Uses dynamic imports to avoid bundling server-only code in client.
 */
export const authMiddleware = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    const { getRequest } = await import("@tanstack/react-start/server")
    const { sessionAccess } = await import("@/src/lib/sessionAccess")
    const { user, isLoggedIn, isAdmin, canManageLendings } =
      await sessionAccess(getRequest().headers)

    return next({
      context: {
        isLoggedIn,
        isAdmin,
        canManageLendings,
        userId: user?.id ?? null,
        user,
      },
      sendContext: {
        isLoggedIn,
      },
    })
  },
)

/**
 * Adds whether the request may see where things are (PRIV-009): members
 * always, visitors who are not logged in when an admin allows it
 */
export const locationAccessMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context }) => {
    const { SettingsRepository } = await import(
      "@/src/repositories/SettingsRepository"
    )
    const seesLocations =
      context.isLoggedIn ||
      (await new SettingsRepository().current()).visitorsSeeLocations
    return next({ context: { seesLocations } })
  })

/**
 * Auth guard middleware that throws an error if the user is not authenticated.
 * Use this middleware for server functions that require authentication.
 */
export const authGuardMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context }) => {
    requireLogin(context)
    const { userId } = context
    if (!userId) {
      throw notLoggedIn()
    }
    // Handlers behind the guard get the user's id as a string
    return next({ context: { userId } })
  })

/**
 * Admin guard middleware that throws an error unless the user has the admin
 * role, confirmed with Kanidm's group membership (SEC-010).
 */
export const adminGuardMiddleware = createMiddleware({ type: "function" })
  .middleware([authMiddleware])
  .server(async ({ next, context }) => {
    requireAdmin(context)
    return next()
  })

/** Lets only those through who may manage all lendings (LEND-003) */
export const lendingAdminGuardMiddleware = createMiddleware({
  type: "function",
})
  .middleware([authGuardMiddleware])
  .server(async ({ next, context }) => {
    requireLendingAdmin(context)
    return next()
  })
