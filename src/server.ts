// Custom server entry: same as TanStack Start's default entry, but a client
// that disconnects mid-request (reload, closed tab, cancelled fetch) is not
// logged as an unhandled error.
// Since @tanstack/start-server-core 1.169.19 the handler rejects with
// request.signal.reason on disconnect, which ends up as a console.error and a
// 500. Upstream: https://github.com/TanStack/router/issues/7991 and #8521.
// Remove this file once Start classifies client disconnects itself.
import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server"
import { NONCE_HEADER, newNonce, securityHeaders } from "./lib/securityHeaders"

const startFetch = createStartHandler(defaultStreamHandler)

/**
 * Adds the security headers to a response. A fresh nonce per request goes
 * into the CSP and, via a request header, to `getRouter` (`src/router.tsx`),
 * which puts it on TanStack's inline scripts.
 */
async function withSecurityHeaders(
  request: Request,
  handle: (request: Request) => Response | Promise<Response>,
): Promise<Response> {
  const nonce = newNonce()
  const headers = new Headers(request.headers)
  // Set here, never taken from the client
  headers.set(NONCE_HEADER, nonce)
  const response = await handle(new Request(request, { headers }))

  const secured = new Response(response.body, response)
  for (const [name, value] of Object.entries(
    securityHeaders({ nonce, production: import.meta.env.PROD }),
  )) {
    // A route that sets its own value (e.g. nosniff on images) keeps it
    if (!secured.headers.has(name)) secured.headers.set(name, value)
  }
  return secured
}

export default createServerEntry({
  async fetch(request, requestOpts) {
    try {
      return await withSecurityHeaders(request, (req) =>
        startFetch(req, requestOpts),
      )
    } catch (error) {
      // Only swallow the abort itself; every other error is rethrown and
      // reported as before
      if (request.signal.aborted && error === request.signal.reason) {
        // 499 Client Closed Request; nobody receives it, it only keeps logs honest
        return new Response(null, { status: 499 })
      }
      throw error
    }
  },
})
