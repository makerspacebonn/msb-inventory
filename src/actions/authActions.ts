import { createServerFn } from "@tanstack/react-start"

// Who is logged in and what this server offers, for all routes - uses dynamic imports to avoid client bundling issues
export const getAuthContext = createServerFn().handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server")
  const { sessionAccess } = await import("@/src/lib/sessionAccess")
  const { getAiConfig } = await import("@/src/lib/aiConfig")
  const { user, isLoggedIn, isAdmin, canManageLendings } = await sessionAccess(
    getRequest().headers,
  )
  return {
    isLoggedIn,
    isAdmin,
    canManageLendings,
    userId: user?.id ?? null,
    aiAvailable: getAiConfig().models.length > 0,
  }
})
