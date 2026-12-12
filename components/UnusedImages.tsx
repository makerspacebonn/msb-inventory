import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { Loader2 } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import {
  checkUnusedImages,
  type ImageCleanup,
  removeUnusedImages,
} from "@/src/actions/imageActions"
import { showError } from "@/src/lib/showError"

/** Space in MB, or in KB below 1 MB (where "0 MB" would say nothing) */
const space = (bytes: number) => {
  const kb = bytes / 1024
  const [value, unit] = kb < 1024 ? [kb, "KB"] : [kb / 1024, "MB"]
  return `${value.toLocaleString("de-DE", { maximumFractionDigits: 1 })} ${unit}`
}

const images = (count: number) => (count === 1 ? "1 Bild" : `${count} Bilder`)

/** OPS-004: admins free the space of images nothing needs anymore */
export function UnusedImages() {
  const [found, setFound] = useState<ImageCleanup | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const handleCheck = async () => {
    setBusy(true)
    try {
      setFound(await checkUnusedImages())
    } catch (error) {
      showError(error, "Die Bilder konnten nicht geprüft werden.")
    } finally {
      setBusy(false)
    }
  }

  const handleRemove = async () => {
    setBusy(true)
    try {
      const removed = await removeUnusedImages()
      if (removed.kind === "ready") {
        toast.success(
          `${images(removed.count)} gelöscht, ${space(removed.bytes)} frei`,
        )
        setFound(null)
      } else {
        setFound(removed)
      }
    } catch (error) {
      showError(error, "Die Bilder konnten nicht gelöscht werden.")
    } finally {
      setBusy(false)
      setConfirming(false)
    }
  }

  return (
    <section aria-label="Ungenutzte Bilder" className="mt-10 space-y-3">
      <h2 className="text-xl font-semibold">Ungenutzte Bilder</h2>
      <p className="text-sm text-muted-foreground">
        Bilder gelöschter oder ersetzter Gegenstände und Orte bleiben, solange
        der Changelog sie wiederherstellen kann. Gelöscht werden nur Bilder, die
        kein Gegenstand, kein Ort und kein Changelog-Eintrag mehr nennt und die
        älter als einen Tag sind. Backups enthalten sie weiterhin.
      </p>

      {found?.kind === "refused" && (
        <p role="alert">
          Die Datenbank nennt kein einziges Bild. Zur Sicherheit wird nichts
          gelöscht.
        </p>
      )}
      {found?.kind === "ready" && (
        <p role="status">
          {found.count === 0
            ? "Keine ungenutzten Bilder."
            : `${images(found.count)} braucht nichts mehr: ${space(found.bytes)}.`}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          className="min-h-11"
          onClick={handleCheck}
          disabled={busy}
        >
          {busy && !confirming && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          )}
          Ungenutzte Bilder suchen
        </Button>
        {found?.kind === "ready" && found.count > 0 && (
          <Button
            variant="destructive"
            className="min-h-11"
            onClick={() => setConfirming(true)}
            disabled={busy}
          >
            Löschen
          </Button>
        )}
      </div>

      <Dialog
        open={confirming}
        onOpenChange={(open) => {
          if (!busy) setConfirming(open)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ungenutzte Bilder löschen</DialogTitle>
            <DialogDescription>
              {found?.kind === "ready" &&
                `${images(found.count)} mit ${space(found.bytes)} löschen? `}
              Was bis dahin wieder gebraucht wird, bleibt. Das Löschen kann nur
              ein Backup rückgängig machen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirming(false)}
              disabled={busy}
            >
              Abbrechen
            </Button>
            <Button
              variant="destructive"
              onClick={handleRemove}
              disabled={busy}
            >
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Löschen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  )
}
