import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { input } from "@/src/lib/input"
import { ROLES } from "@/src/lib/roles"

// Who is logged in and what this server offers, for all routes - uses dynamic imports to avoid client bundling issues
export const getAuthContext = createServerFn().handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server")
  const { sessionAccess } = await import("@/src/lib/sessionAccess")
  const { getAiConfig } = await import("@/src/lib/aiConfig")
  const { SettingsRepository } = await import(
    "@/src/repositories/SettingsRepository"
  )
  const { user, isLoggedIn, isAdmin, canManageLendings } = await sessionAccess(
    getRequest().headers,
  )
  return {
    isLoggedIn,
    // Visitors may be kept from seeing locations (PRIV-009)
    seesLocations:
      isLoggedIn ||
      (await new SettingsRepository().current()).visitorsSeeLocations,
    isAdmin,
    canManageLendings,
    userId: user?.id ?? null,
    aiAvailable: getAiConfig().models.length > 0,
  }
})

// Which ways to log in this server offers, for the login page
export const getAuthConfig = createServerFn().handler(async () => {
  // Import dynamically to avoid bundling server code in client
  const { kanidmConfigured } = await import("@/src/lib/auth")
  const { devLoginEnabled } = await import("@/src/lib/devLogin")
  return { kanidmConfigured, devLoginEnabled }
})

// Logs in as a test user; only where dev login is enabled (signInAsDevUser
// refuses otherwise)
export const devLogin = createServerFn({ method: "POST" })
  .validator(input(z.enum(ROLES)))
  .handler(async ({ data: role }) => {
    const { getRequest } = await import("@tanstack/react-start/server")
    const { signInAsDevUser } = await import("@/src/lib/devLogin")
    await signInAsDevUser(role, getRequest().headers)
  })
