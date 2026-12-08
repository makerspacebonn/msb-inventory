import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { useRouter } from "@tanstack/react-router"
import { useAuth } from "@/src/context/AuthContext"
import { LOGIN_DONE_PATH } from "@/src/lib/loginReturn"

/**
 * Covers the page when the login has ended (UX-033). The page stays as it is
 * below, with everything entered; the login opens in a second tab, so that
 * nothing here has to be reloaded. Closes by itself after logging in
 */
export function LoginEndedDialog() {
  const { loginEnded, continueLoggedOut } = useAuth()
  const router = useRouter()

  const logIn = () => {
    const search = new URLSearchParams({
      redirect: LOGIN_DONE_PATH,
      auto: "true",
    })
    // Not a link: only a tab opened by a script may close itself again
    window.open(`/login?${search}`, "_blank")
  }

  const goOn = async () => {
    continueLoggedOut()
    // Pages that need a login now say so
    await router.invalidate()
  }

  return (
    // No way to close it by accident: that would give up what was entered
    <Dialog open={loginEnded}>
      <DialogContent
        showCloseButton={false}
        // The dialog itself instead of its first button: it can appear while
        // the user is typing, and Enter or space would press the button
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          if (event.currentTarget instanceof HTMLElement) {
            event.currentTarget.focus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>Du bist nicht mehr angemeldet</DialogTitle>
          <DialogDescription>
            Melde dich in einem neuen Tab wieder an und mach danach hier weiter.
            Was du eingegeben hast, bleibt erhalten. Ohne Anmeldung geht nicht
            Gespeichertes verloren.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={goOn}>
            Ohne Anmeldung weiter
          </Button>
          <Button onClick={logIn}>Anmelden</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
