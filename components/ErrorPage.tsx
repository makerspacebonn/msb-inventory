import { Button } from "@components/ui/button"
import { Link, useLocation } from "@tanstack/react-router"
import { errorMessage, errorReport, isAppError } from "@/src/lib/errors"
import { returnTo } from "@/src/lib/loginReturn"

/**
 * Shown when a route can't load. Offers the login when that's what's
 * missing; other unexpected errors get a general message, as theirs may be
 * technical, plus the id they were logged under
 */
export function ErrorPage({ error }: { error: unknown }) {
  const report = errorReport(error)
  const href = useLocation({ select: (location) => location.href })
  return (
    <div className="mx-auto max-w-md space-y-4 py-12 text-center">
      <h1 className="text-xl font-semibold">
        {report
          ? "Etwas ist schiefgelaufen."
          : errorMessage(error, "Etwas ist schiefgelaufen.")}
      </h1>
      {report && <p className="text-muted-foreground">{report}</p>}
      {isAppError(error, "UNAUTHORIZED") ? (
        <Button asChild>
          <Link to="/login" search={returnTo(href)}>
            Anmelden
          </Link>
        </Button>
      ) : (
        <Button asChild variant="outline">
          <Link to="/">Zur Startseite</Link>
        </Button>
      )}
    </div>
  )
}
