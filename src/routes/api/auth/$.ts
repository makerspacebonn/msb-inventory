import { createFileRoute } from "@tanstack/react-router"
import { auth } from "@/src/lib/auth"

// The admin plugin brings its own endpoints (set roles, impersonate, ...).
// The app doesn't use them, and they would skip the admin check with Kanidm
// (SEC-010), so they don't exist from outside
const notFound = () => new Response("Not Found", { status: 404 })

function handle(request: Request) {
  if (new URL(request.url).pathname.startsWith("/api/auth/admin/")) {
    return notFound()
  }
  return auth.handler(request)
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => handle(request),
      POST: ({ request }) => handle(request),
    },
  },
})
