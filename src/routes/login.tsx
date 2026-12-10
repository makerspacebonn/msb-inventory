import { Button } from "@components/ui/button"
import { createFileRoute } from "@tanstack/react-router"
import { createServerFn } from "@tanstack/react-start"
import { useEffect, useRef, useState } from "react"
import { signIn } from "@/src/lib/auth-client"
import { errorMessage } from "@/src/lib/errors"
import { safeReturnPath } from "@/src/lib/loginReturn"

const getAuthConfig = createServerFn().handler(async () => {
  // Import dynamically to avoid bundling server code in client
  const { kanidmConfigured } = await import("@/src/lib/auth")
  const { devLoginEnabled } = await import("@/src/lib/devLogin")
  return { kanidmConfigured, devLoginEnabled }
})

const devLogin = createServerFn({ method: "POST" })
  .validator((role: "admin" | "user") => {
    if (role !== "admin" && role !== "user") throw new Error("Invalid role")
    return role
  })
  .handler(async ({ data: role }) => {
    const { getRequest } = await import("@tanstack/react-start/server")
    const { signInAsDevUser } = await import("@/src/lib/devLogin")
    await signInAsDevUser(role, getRequest().headers)
    return { success: true }
  })

type LoginSearch = {
  redirect?: string // the page to return to
  auto?: true // go straight to the login service
  error?: string // why the login service sent the user back
}

// better-auth's codes, sent back after a failed Kanidm login. Shown by code
// only: the parameter is in the address and anyone can put text there
const LOGIN_ERRORS: Record<string, string> = {
  // SEC-011: another Kanidm identity is linked to the account with this email
  unable_to_link_account:
    "Dein Kanidm-Zugang gehört nicht zu dem Konto mit deiner E-Mail-Adresse. Bitte wende dich an einen Admin.",
}
const LOGIN_FAILED =
  "Die Anmeldung mit Kanidm hat nicht geklappt. Bitte versuch es noch einmal."

export const Route = createFileRoute("/login")({
  component: LoginPage,
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    redirect: safeReturnPath(search.redirect),
    auto: search.auto === true ? true : undefined,
    error: typeof search.error === "string" ? search.error : undefined,
  }),
  head: () => ({
    meta: [{ title: "Login | MSB Inventar" }],
  }),
  loader: async () => {
    const config = await getAuthConfig()
    return {
      showKanidm: config.kanidmConfigured,
      showDevLogin: config.devLoginEnabled,
    }
  },
})

function LoginPage() {
  const { showKanidm, showDevLogin } = Route.useLoaderData()
  const { redirect = "/", auto, error: returnedError } = Route.useSearch()
  const [error, setError] = useState(
    returnedError ? (LOGIN_ERRORS[returnedError] ?? LOGIN_FAILED) : "",
  )
  const [loading, setLoading] = useState(false)

  const handleOAuthLogin = async (providerId: "kanidm", label: string) => {
    setLoading(true)
    setError("")
    try {
      const result = await signIn.social({
        provider: providerId,
        // With the origin: better-auth allows only some characters in paths
        callbackURL: new URL(redirect, window.location.origin).href,
        // Back here with ?error=, not to better-auth's English error page
        errorCallbackURL: new URL("/login", window.location.origin).href,
      })
      // If we get here without redirect, there was an error
      if (result?.error) {
        setError(result.error.message || `${label} Login fehlgeschlagen`)
        setLoading(false)
      }
    } catch (err) {
      // biome-ignore lint/suspicious/noConsole: runs in the browser
      console.error(`${label} OAuth error:`, err)
      setError(
        err instanceof Error ? err.message : `${label} Login fehlgeschlagen`,
      )
      setLoading(false)
    }
  }

  const handleDevLogin = async (role: "admin" | "user") => {
    setLoading(true)
    setError("")
    try {
      await devLogin({ data: role })
      // Full reload so root context and session cache pick up the new cookie
      window.location.href = redirect
    } catch (err) {
      // biome-ignore lint/suspicious/noConsole: runs in the browser
      console.error("Dev login error:", err)
      setError(errorMessage(err, "Dev Login fehlgeschlagen"))
      setLoading(false)
    }
  }

  // Once, also in StrictMode; where there's a choice, the user makes it
  const started = useRef(false)
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on arrival
  useEffect(() => {
    if (!auto || !showKanidm || showDevLogin || started.current) return
    started.current = true
    void handleOAuthLogin("kanidm", "Kanidm")
  }, [])

  return (
    <div className="max-w-md mx-auto mt-20 p-6">
      <h1 className="text-2xl font-bold mb-6 text-center">Anmelden</h1>
      {error && <div role="alert">{error}</div>}
      <div className="flex flex-col gap-3">
        {showKanidm && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => handleOAuthLogin("kanidm", "Kanidm")}
            disabled={loading}
          >
            Mit Kanidm anmelden
          </Button>
        )}
        {showDevLogin && (
          <>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => handleDevLogin("admin")}
              disabled={loading}
            >
              Als Dev-Admin anmelden
            </Button>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => handleDevLogin("user")}
              disabled={loading}
            >
              Als Dev-User anmelden
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
