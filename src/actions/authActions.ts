import { createServerFn } from "@tanstack/react-start"
import { isAdmin } from "@/src/lib/roles"

// Who is logged in and what this server offers, for all routes - uses dynamic imports to avoid client bundling issues
export const getAuthContext = createServerFn().handler(async () => {
  const { getRequest } = await import("@tanstack/react-start/server")
  const { auth } = await import("@/src/lib/auth")
  const { getAiConfig } = await import("@/src/lib/aiConfig")
  const request = getRequest()
  const session = await auth.api.getSession({ headers: request.headers })
  return {
    isLoggedIn: !!session?.user,
    isAdmin: isAdmin(session?.user),
    userId: session?.user?.id ?? null,
    aiAvailable: getAiConfig().models.length > 0,
  }
})
