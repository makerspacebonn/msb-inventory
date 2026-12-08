import { adminClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

export const authClient = createAuthClient({
  baseURL: typeof window !== "undefined" ? window.location.origin : undefined,
  plugins: [adminClient()],
})

export const { signIn, signUp, signOut, useSession, getSession } = authClient

/** Asks the server again whether the user is still logged in */
export const checkSession = () => authClient.$store.notify("$sessionSignal")

/** Tells the app's other tabs that the user has logged in */
export const LOGIN_CHANNEL = "msb-login"
