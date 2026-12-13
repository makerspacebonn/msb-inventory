import { Button } from "@components/ui/button"
import { Link, useLocation, useRouteContext } from "@tanstack/react-router"
import { ADMIN_LAPSED_MESSAGE } from "@/src/lib/access"
import { returnTo } from "@/src/lib/loginReturn"

/**
 * Says why an admin can't act as one right now: their login at Kanidm ended,
 * so the app couldn't confirm the rights (SEC-010). A new login brings them
 * back; until then they are a member
 */
export function AdminLapsedNotice() {
  const { adminLapsed } = useRouteContext({ from: "__root__" })
  const href = useLocation({ select: (location) => location.href })
  if (!adminLapsed) return null
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b bg-muted px-4 py-2 text-sm"
    >
      <p>{ADMIN_LAPSED_MESSAGE}</p>
      <Button asChild size="sm" variant="outline">
        <Link to="/login" search={{ ...returnTo(href), auto: true }}>
          Neu anmelden
        </Link>
      </Button>
    </div>
  )
}
