// src/router.tsx
// Must come first: configures zod before any schema is created
import "./lib/zodConfig"
import { ErrorPage } from "@components/ErrorPage"
import { createRouter } from "@tanstack/react-router"
import { createIsomorphicFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"
import { NONCE_HEADER } from "./lib/securityHeaders"

import { routeTree } from "./routeTree.gen"

// The CSP nonce of the current request (set in src/server.ts), so the
// inline scripts TanStack renders on the server are allowed to run
const getCspNonce = createIsomorphicFn()
  .server(() => getRequest().headers.get(NONCE_HEADER) ?? undefined)
  .client(() => undefined)

export function getRouter() {
  return createRouter({
    ssr: { nonce: getCspNonce() },
    routeTree,
    // Filled by the root route's beforeLoad on every navigation
    context: {
      isLoggedIn: false,
      isAdmin: false,
      adminLapsed: false,
      canManageLendings: false,
      seesLocations: false,
      userId: null,
      aiAvailable: false,
    },
    scrollRestoration: true,
    defaultNotFoundComponent: () => <div>Not Found</div>,
    defaultErrorComponent: ({ error }) => <ErrorPage error={error} />,
  })
}
