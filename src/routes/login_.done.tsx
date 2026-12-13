import { Button } from "@components/ui/button"
import { createFileRoute, Link } from "@tanstack/react-router"
import { useEffect } from "react"
import { useAuth } from "@/src/context/AuthContext"
import { LOGIN_CHANNEL } from "@/src/lib/auth-client"
import { titleHead } from "@/src/lib/pageTitle"

// End of a login in a second tab (LoginEndedDialog): tells the tab the user
// came from and closes this one
export const Route = createFileRoute("/login_/done")({
  component: LoginDone,
  head: () => titleHead("Angemeldet"),
})

function LoginDone() {
  const { isLoggedIn, isLoading } = useAuth()

  useEffect(() => {
    if (!isLoggedIn) return
    const channel = new BroadcastChannel(LOGIN_CHANNEL)
    channel.postMessage("logged-in")
    // Browsers may refuse after the visit to the login service; then the
    // text below says what to do
    const timer = setTimeout(() => window.close(), 100)
    return () => {
      clearTimeout(timer)
      channel.close()
    }
  }, [isLoggedIn])

  if (isLoading) return null
  return (
    <div className="mx-auto max-w-md space-y-4 py-12 text-center">
      <h1 className="text-xl font-semibold">
        {isLoggedIn ? "Du bist wieder angemeldet" : "Du bist nicht angemeldet"}
      </h1>
      {isLoggedIn ? (
        <p className="text-muted-foreground">
          Schließe diesen Tab und mach im vorherigen weiter.
        </p>
      ) : (
        <Button asChild>
          <Link to="/login">Anmelden</Link>
        </Button>
      )}
    </div>
  )
}
