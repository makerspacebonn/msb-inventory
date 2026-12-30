import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import { Link, useRouteContext } from "@tanstack/react-router"
import { MenuIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { useAuth } from "@/src/context/AuthContext"
import { useLabelSheet } from "@/src/context/LabelSheetContext"
import { useLendingList } from "@/src/hooks/useLendingList"
import { lendingListParam } from "@/src/lib/lendingList"
import { ThemeSwitch } from "./ThemeSwitch"

const linkClass =
  "flex min-h-11 items-center transition-colors hover:text-brand-text"

// Menu behind the hamburger icon, on every screen size. Holds the rarely
// used pages and the light/dark switch; on small screens also the main pages and the account, which
// don't fit into the header there.
export function SiteMenu({
  account,
}: {
  account: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const { isLoggedIn, isAdmin } = useAuth()
  const { canManageLendings, seesLocations } = useRouteContext({
    from: "__root__",
  })
  const lendingList = useLendingList()
  const labelSheet = useLabelSheet()
  const close = () => setOpen(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Menü öffnen">
          <MenuIcon className="w-5 h-5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="top-0 right-0 left-auto h-full overflow-y-auto w-72 max-w-72 sm:max-w-72 translate-x-0 translate-y-0 content-start rounded-none border-y-0 border-r-0 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right">
        <DialogTitle>Menü</DialogTitle>
        <DialogDescription className="sr-only">
          Weitere Seiten und Konto
        </DialogDescription>
        <nav aria-label="Menü" className="flex flex-col">
          <div className="flex flex-col md:hidden">
            <Link to="/items" className={linkClass} onClick={close}>
              Items
            </Link>
            {seesLocations && (
              <Link to="/locations" className={linkClass} onClick={close}>
                Orte
              </Link>
            )}
          </div>
          {isLoggedIn && (
            <Link to="/lendings" className={linkClass} onClick={close}>
              Meine Ausleihen
            </Link>
          )}
          {isLoggedIn && lendingList.ids.length > 0 && (
            <Link
              to="/lend"
              search={{ items: lendingListParam(lendingList.ids) }}
              className={linkClass}
              onClick={close}
            >
              Ausleihliste ({lendingList.ids.length})
            </Link>
          )}
          {canManageLendings && (
            <Link to="/lendings/all" className={linkClass} onClick={close}>
              Alle Ausleihen
            </Link>
          )}
          {isLoggedIn && (
            <Link to="/shopping-list" className={linkClass} onClick={close}>
              Einkaufsliste
            </Link>
          )}
          {isLoggedIn && (
            <Link to="/labels" className={linkClass} onClick={close}>
              Etiketten drucken
              {labelSheet.labelCount > 0 && ` (${labelSheet.labelCount})`}
            </Link>
          )}
          {isLoggedIn && (
            <Link to="/printers" className={linkClass} onClick={close}>
              Drucker
            </Link>
          )}
          <Link to="/guides" className={linkClass} onClick={close}>
            Anleitungen
          </Link>
          <Link
            to="/changelog"
            search={{ page: 1 }}
            className={linkClass}
            onClick={close}
          >
            Changelog
          </Link>
          <Link
            to="/stats"
            search={{ days: 30 }}
            className={linkClass}
            onClick={close}
          >
            Statistik
          </Link>
          {isLoggedIn && (
            <Link to="/ai-access" className={linkClass} onClick={close}>
              KI-Zugang
            </Link>
          )}
          {isAdmin && (
            <Link to="/users" className={linkClass} onClick={close}>
              Konten
            </Link>
          )}
          {isAdmin && (
            <Link to="/settings" className={linkClass} onClick={close}>
              Einstellungen
            </Link>
          )}
          {isAdmin && (
            <Link to="/backup" className={linkClass} onClick={close}>
              Backup
            </Link>
          )}
        </nav>
        <div className="md:hidden pt-4 mt-2 border-t border-border">
          {account(close)}
        </div>
        <div className="pt-4 mt-2 border-t border-border">
          <ThemeSwitch />
        </div>
      </DialogContent>
    </Dialog>
  )
}
