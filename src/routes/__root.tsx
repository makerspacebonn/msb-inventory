import { AdminLapsedNotice } from "@components/AdminLapsedNotice"
import { SiteMenu } from "@components/header/SiteMenu"
import { ItemSearch } from "@components/ItemSearch"
import { LoginEndedDialog } from "@components/LoginEndedDialog"
import { Button } from "@components/ui/button"
import { Toaster } from "@components/ui/sonner"
import {
  createRootRouteWithContext,
  HeadContent,
  Link,
  Outlet,
  ScriptOnce,
  Scripts,
  useLocation,
  useRouter,
} from "@tanstack/react-router"
import { LogInIcon, LogOutIcon, PlusIcon } from "lucide-react"
import type { ReactNode } from "react"
import { getAuthContext } from "@/src/actions/authActions"
import { AuthProvider, useAuth } from "@/src/context/AuthContext"
import { LabelSheetProvider } from "@/src/context/LabelSheetContext"
import { earlyInputScript } from "@/src/hooks/useEarlyInput"
import { returnTo } from "@/src/lib/loginReturn"
import { pageTitle, SITE_NAME } from "@/src/lib/pageTitle"
import { showError } from "@/src/lib/showError"
import { themeScript } from "@/src/lib/theme"
import appCss from "../styles.css?url"

// Define the router context type
type RouterContext = {
  isLoggedIn: boolean
  isAdmin: boolean
  /** An admin whose rights wait for a new login, as Kanidm's login ended */
  adminLapsed: boolean
  /** May manage all lendings (LEND-003) */
  canManageLendings: boolean
  /** May see where things are: members, and visitors if allowed (PRIV-009) */
  seesLocations: boolean
  userId: string | null
  /** Whether an AI model is configured; without one, its features are hidden */
  aiAvailable: boolean
}

export const Route = createRootRouteWithContext<RouterContext>()({
  // beforeLoad fetches auth and provides context to child routes
  beforeLoad: async () => {
    const authContext = await getAuthContext()
    return authContext
  },
  head: () => ({
    meta: [
      {
        charSet: "utf-8",
      },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      },
      {
        title: pageTitle(),
      },
      {
        // Browser bar in the header colour (styleguide: Tannenschwarz)
        name: "theme-color",
        content: "#13201a",
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "icon",
        type: "image/png",
        href: "/img/msb-favicon.png",
      },
    ],
  }),
  component: RootComponent,
  notFoundComponent: () => <div>Not Found</div>,
})

function RootComponent() {
  return (
    <AuthProvider>
      <LabelSheetProvider>
        <RootDocument>
          <Outlet />
        </RootDocument>
      </LabelSheetProvider>
    </AuthProvider>
  )
}

function AuthButtons({ onAction }: { onAction?: () => void }) {
  const { isLoggedIn, isLoading, user, logout } = useAuth()
  const router = useRouter()
  const href = useLocation({ select: (location) => location.href })

  if (isLoading) {
    return null
  }

  const handleLogout = async () => {
    onAction?.()
    try {
      await logout()
    } catch (error) {
      showError(
        error,
        "Abmelden hat nicht geklappt. Bitte versuch es noch einmal.",
      )
      return
    }
    await router.invalidate()
  }

  if (isLoggedIn && user) {
    return (
      <div className="flex items-center gap-2">
        {user.image && (
          <img
            src={user.image}
            alt={user.name || "User"}
            className="w-8 h-8 rounded-full"
            title={user.name || undefined}
          />
        )}
        <span className="text-sm">{user.name || user.email}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleLogout}
          aria-label="Abmelden"
        >
          <LogOutIcon className="w-4 h-4" />
        </Button>
      </div>
    )
  }

  if (isLoggedIn) {
    return (
      <Button
        variant="ghost"
        size="sm"
        onClick={handleLogout}
        aria-label="Abmelden"
      >
        <LogOutIcon className="w-4 h-4" />
      </Button>
    )
  }

  return (
    <Button variant="ghost" size="sm" asChild>
      <Link
        to="/login"
        search={returnTo(href)}
        onClick={onAction}
        aria-label="Anmelden"
      >
        <LogInIcon className="w-4 h-4" />
      </Link>
    </Button>
  )
}

// Styleguide app bar: hover on "Leiste Hover", the current page as a full
// Markengrün fill with bold Tinte text
const mainLinkClass =
  "flex min-h-11 items-center rounded-md px-3 transition-colors [&:not([data-status=active])]:hover:bg-sidebar-accent data-[status=active]:bg-sidebar-primary data-[status=active]:text-sidebar-primary-foreground data-[status=active]:font-bold"

function MainLinks() {
  const { seesLocations } = Route.useRouteContext()
  return (
    <>
      <Link to="/items" className={mainLinkClass}>
        Items
      </Link>
      {seesLocations && (
        <Link to="/locations" className={mainLinkClass}>
          Orte
        </Link>
      )}
    </>
  )
}

// Add-item shortcut, only for users who may add items
function AddItemButton() {
  const { isLoggedIn } = useAuth()
  if (!isLoggedIn) return null
  return (
    <Button variant="secondary" size="sm" asChild>
      <Link
        to="/items/add"
        aria-label="Item hinzufügen"
        title="Item hinzufügen"
      >
        <PlusIcon className="w-4 h-4" />
      </Link>
    </Button>
  )
}

// Photo search from the search field (UX-051); it uses an AI call, so
// logged-in users only, and only with a model configured
function useCanPhotoSearch() {
  const { isLoggedIn } = useAuth()
  const { aiAvailable } = Route.useRouteContext()
  return isLoggedIn && aiAvailable
}

function RootDocument({ children }: Readonly<{ children: ReactNode }>) {
  const canPhotoSearch = useCanPhotoSearch()
  const onHomePage = useLocation({
    select: (location) => location.pathname === "/",
  })
  return (
    // The theme script sets the `dark` class before React hydrates
    <html lang="de" suppressHydrationWarning>
      <head>
        {/* Light or dark before the first paint (UX-032) */}
        <ScriptOnce>{themeScript}</ScriptOnce>
        <ScriptOnce>{earlyInputScript}</ScriptOnce>
        <HeadContent />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </head>
      <body>
        <Toaster richColors position="top-center" expand={true} />
        <LoginEndedDialog />
        <div className="flex flex-col min-h-screen">
          {/* Stays on top while scrolling. Solid background, no backdrop
              blur: a filter would pin the search results (position: fixed
              on phones) to the header instead of the screen */}
          {/* The styleguide's app bar ("Leiste", Tannenschwarz in both
              modes), so the logo is always the negative version. Phones
              show only the cube; the full logo is then in the footer */}
          {/* `dark`: buttons, search field and focus ring use the dark
              roles, as on the bar's background */}
          <header className="dark sticky top-0 z-40 flex h-(--app-bar-height) flex-col justify-center bg-sidebar text-sidebar-foreground py-1 px-4 border-b border-sidebar-border">
            <div className="flex flex-row items-center gap-1 md:gap-4">
              {/* The pictures let clicks through to the link and can't be
                  dragged or selected: in Safari the wide logo's text part
                  got selected and showed no link pointer (UX-084) */}
              <Link
                to="/"
                draggable={false}
                className="flex size-11 flex-shrink-0 cursor-pointer select-none items-center md:w-auto"
              >
                <img
                  src="/img/msb-cube.png"
                  alt="MakerSpace Bonn"
                  draggable={false}
                  className="pointer-events-none h-8 w-auto md:hidden"
                />
                <img
                  src="/img/msb-logo-negativ.png"
                  alt="MakerSpace Bonn"
                  width={1059}
                  height={160}
                  draggable={false}
                  className="pointer-events-none hidden h-6 w-auto md:block"
                />
              </Link>
              <nav
                aria-label="Hauptnavigation"
                className="hidden md:flex items-center gap-2"
              >
                <MainLinks />
              </nav>
              {/* Search fills the space between the pages and the actions;
                  the home page has its own, larger one (UX-058) */}
              {onHomePage ? (
                <div className="flex-1" />
              ) : (
                <ItemSearch photoSearch={canPhotoSearch} />
              )}
              <div className="flex flex-shrink-0 items-center justify-end gap-1 md:gap-4">
                <AddItemButton />
                <div className="hidden md:block">
                  <AuthButtons />
                </div>
                <SiteMenu
                  account={(close) => <AuthButtons onAction={close} />}
                />
              </div>
            </div>
          </header>
          <AdminLapsedNotice />
          <main className="flex-grow p-4">{children}</main>
          <footer className="flex flex-col items-center gap-3 py-6 px-4 border-t border-border text-sm text-muted-foreground">
            {/* Colour logo on light, negative on dark (styleguide) */}
            <img
              src="/img/msb-logo-farbe.png"
              alt="MakerSpace Bonn"
              className="h-5 w-auto dark:hidden"
            />
            <img
              src="/img/msb-logo-negativ.png"
              alt="MakerSpace Bonn"
              className="hidden h-5 w-auto dark:block"
            />
            <span>
              {SITE_NAME} v{__APP_VERSION__}
            </span>
          </footer>
        </div>
        <Scripts />
      </body>
    </html>
  )
}
