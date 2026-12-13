import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react"
import type { User } from "@/src/drizzle/schema"
import {
  checkSession,
  LOGIN_CHANNEL,
  signOut,
  useSession,
} from "@/src/lib/auth-client"
import { isAdmin } from "@/src/lib/roles"
import { msUntilSessionCheck } from "@/src/lib/sessionCheck"

type AuthContextType = {
  isLoggedIn: boolean
  isAdmin: boolean
  isLoading: boolean
  user: User | null
  logout: () => Promise<void>
  refresh: () => Promise<void>
  /**
   * The login ended without logging out here, e.g. it expired. Until the user
   * logs in again or goes on without, `isLoggedIn` and `user` stay as they
   * were: the page keeps everything entered, below the LoginEndedDialog
   */
  loginEnded: boolean
  continueLoggedOut: () => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const { data: current, isPending, refetch } = useSession()
  // The session this page was last used with, and the one the user left
  const [last, setLast] = useState(current)
  const [leftId, setLeftId] = useState<string | null>(null)
  if (current && current !== last) setLast(current)

  const session = current ?? (last?.session.id === leftId ? null : last)
  const loginEnded = !current && !!session

  // Notice the end while the page is open. When the tab becomes visible
  // again, better-auth asks on its own; regular polling would keep a
  // forgotten tab logged in forever
  const expiresAt = current?.session.expiresAt
  const expiry = expiresAt ? new Date(expiresAt).getTime() : null
  useEffect(() => {
    if (expiry === null) return
    let timer: ReturnType<typeof setTimeout>
    const wait = () => {
      timer = setTimeout(
        () => {
          checkSession()
          wait()
        },
        msUntilSessionCheck(new Date(expiry), new Date()),
      )
    }
    wait()
    return () => clearTimeout(timer)
  }, [expiry])

  // Logged in again in another tab
  useEffect(() => {
    const channel = new BroadcastChannel(LOGIN_CHANNEL)
    channel.onmessage = checkSession
    return () => channel.close()
  }, [])

  const isLoggedIn = !!session?.user
  const user = session?.user as User | null
  const isAdminUser = isAdmin(user)

  const logout = async () => {
    // signOut reports failures (e.g. a rejected origin) instead of throwing;
    // its text is for developers, the page says that logging out failed
    const { error } = await signOut()
    if (error) throw new Error("Abmelden fehlgeschlagen")
    setLeftId(session?.session.id ?? null)
    await refetch()
  }

  const refresh = async () => {
    await refetch()
  }

  return (
    <AuthContext.Provider
      value={{
        isLoggedIn,
        isAdmin: isAdminUser,
        isLoading: isPending && !session,
        user,
        logout,
        refresh,
        loginEnded,
        continueLoggedOut: () => setLeftId(session?.session.id ?? null),
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider")
  }
  return context
}
