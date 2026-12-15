import { QrScanner } from "@components/lending/QrScanner"
import { Button } from "@components/ui/button"
import { Link, useNavigate } from "@tanstack/react-router"
import { CameraIcon, HistoryIcon, QrCodeIcon, XIcon } from "lucide-react"
import { useState } from "react"
import { labelTarget } from "@/src/lib/labelScan"

/**
 * The full-screen search before anything is typed (UX-071): the last
 * searches on this device, the photo search and scanning a label
 */
export function SearchStart({
  recentSearches,
  onRepeat,
  onForget,
  photoSearch,
}: {
  /** Empty for visitors, see `recentSearches.ts` */
  recentSearches: string[]
  onRepeat: (search: string) => void
  onForget: (search: string) => void
  photoSearch: boolean
}) {
  const [scanning, setScanning] = useState(false)

  if (scanning) return <LabelScan onBack={() => setScanning(false)} />
  return (
    <div className="grid gap-6 p-3">
      {recentSearches.length > 0 && (
        <section aria-labelledby="recent-searches" className="grid gap-1">
          <h2
            id="recent-searches"
            className="text-sm font-medium text-muted-foreground"
          >
            Zuletzt gesucht
          </h2>
          <ul className="grid">
            {recentSearches.map((search) => (
              <li key={search} className="flex items-center">
                <button
                  type="button"
                  onClick={() => onRepeat(search)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md px-2 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <HistoryIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="truncate">{search}</span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11 shrink-0"
                  aria-label={`„${search}“ aus „Zuletzt gesucht“ entfernen`}
                  onClick={() => onForget(search)}
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="grid gap-2">
        {photoSearch && (
          <Button variant="secondary" className="h-12 justify-start" asChild>
            <Link to="/items/photo" replace>
              <CameraIcon aria-hidden="true" />
              Mit Foto suchen
            </Link>
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          className="h-12 justify-start"
          onClick={() => setScanning(true)}
        >
          <QrCodeIcon aria-hidden="true" />
          Etikett scannen
        </Button>
      </div>
    </div>
  )
}

/** Scans an item or location label and opens its page */
function LabelScan({ onBack }: { onBack: () => void }) {
  const navigate = useNavigate()
  const [notice, setNotice] = useState("")

  const onScan = (text: string) => {
    const target = labelTarget(text)
    if (!target) {
      setNotice("Das ist kein Etikett aus dem Inventar.")
      return
    }
    const params =
      target.kind === "item"
        ? { to: "/i/$itemId", params: { itemId: String(target.id) } }
        : { to: "/l/$locationId", params: { locationId: String(target.id) } }
    void navigate({ ...params, replace: true })
  }

  return (
    <section aria-labelledby="label-scan" className="grid gap-3 p-3">
      <h2 id="label-scan" className="font-medium">
        Etikett scannen
      </h2>
      <p className="text-sm text-muted-foreground">
        Halte die Kamera auf den QR-Code eines Items oder Orts.
      </p>
      <QrScanner
        onScan={onScan}
        missingHint="Hier gibt es keine Kamera. Such stattdessen nach dem Namen oder der ID."
      />
      <p aria-live="polite" className="min-h-6 font-medium text-warning">
        {notice}
      </p>
      <Button type="button" variant="outline" className="h-11" onClick={onBack}>
        Zurück
      </Button>
    </section>
  )
}
