import { ConfirmDialog } from "@components/ConfirmDialog"
import { UnusedImages } from "@components/UnusedImages"
import { Button } from "@components/ui/button"
import { createFileRoute } from "@tanstack/react-router"
import { Download, Loader2, RotateCcw, Trash2 } from "lucide-react"
import { useState } from "react"
import {
  type BackupInfo,
  checkBackup,
  checkRestore,
  deleteBackup,
  listBackups,
  type RestoreResult,
  startBackup,
  startRestore,
} from "@/src/actions/backupActions"
import { requireAdmin } from "@/src/lib/access"
import {
  KEEP_BACKUPS_DAYS,
  KEEP_NEWEST_BACKUPS,
} from "@/src/lib/backupRetention"
import { errorMessage } from "@/src/lib/errors"
import { formatMoment } from "@/src/lib/formatMoment"
import { titleHead } from "@/src/lib/pageTitle"
import { showError } from "@/src/lib/showError"
import { waitForTask } from "@/src/lib/waitForTask"

export const Route = createFileRoute("/backup")({
  component: BackupPage,
  beforeLoad: ({ context }) => requireAdmin(context),
  loader: () => listBackups(),
  head: () => titleHead("Backup"),
})

function BackupPage() {
  const initialBackups = Route.useLoaderData()
  const [backups, setBackups] = useState<BackupInfo[]>(initialBackups)
  const [isGenerating, setIsGenerating] = useState(false)
  const [restoreResult, setRestoreResult] = useState<string | null>(null)

  const handleGenerate = async () => {
    setIsGenerating(true)
    try {
      const taskId = await startBackup()
      const newBackup = await waitForTask(() => checkBackup({ data: taskId }))
      setBackups((prev) => [newBackup, ...prev])
    } catch (error) {
      showError(error, "Das Backup konnte nicht erstellt werden.")
    } finally {
      setIsGenerating(false)
    }
  }

  const handleDelete = async (filename: string) => {
    try {
      await deleteBackup({ data: filename })
    } catch (error) {
      showError(error, "Das Backup konnte nicht gelöscht werden.")
      return false
    }
    setBackups((prev) => prev.filter((b) => b.filename !== filename))
  }

  // The outcome, good or bad, shows on the page
  const handleRestore = async (filename: string) => {
    setRestoreResult(null)
    try {
      const taskId = await startRestore({ data: filename })
      const result = await waitForTask(() => checkRestore({ data: taskId }))
      setRestoreResult(restoreSummary(result))
    } catch (error) {
      // biome-ignore lint/suspicious/noConsole: runs in the browser
      console.error("Restore failed:", error)
      setRestoreResult(errorMessage(error, "Wiederherstellung fehlgeschlagen"))
    }
  }

  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Backup</h1>
      <div className="mb-6">
        <Button
          onClick={handleGenerate}
          disabled={isGenerating}
          className="w-full sm:w-auto"
        >
          {isGenerating ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Backup wird erstellt...
            </>
          ) : (
            "Neues Backup erstellen"
          )}
        </Button>
      </div>

      <h2 className="mb-2 text-xl font-semibold">Verfügbare Backups</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Backups enthalten Konten und werden nach {KEEP_BACKUPS_DAYS} Tagen
        automatisch gelöscht. Die neuesten {KEEP_NEWEST_BACKUPS} bleiben immer.
      </p>

      {restoreResult && (
        <div className="mb-4 p-4 bg-muted rounded-lg">
          <p>{restoreResult}</p>
        </div>
      )}

      {backups.length === 0 ? (
        <p className="text-muted-foreground">Keine Backups vorhanden.</p>
      ) : (
        <div className="space-y-2">
          {backups.map((backup) => (
            <div
              key={backup.filename}
              data-testid="backup-row"
              className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0">
                {/* A long name without spaces: wraps anywhere, instead of
                    pushing the page wider than a phone */}
                <p className="break-all font-medium">{backup.filename}</p>
                <p className="text-sm text-muted-foreground">
                  {formatMoment(new Date(backup.createdAt))} &middot;{" "}
                  {backup.sizeFormatted}
                </p>
              </div>
              {/* On phones a row of large buttons, with the delete button
                  apart at the end */}
              <div className="grid shrink-0 grid-cols-[1fr_1fr_auto] gap-2 sm:flex">
                <Button variant="outline" size="sm" asChild>
                  <a href={`/backup/download/${backup.filename}`} download>
                    <Download className="mr-2 h-4 w-4" />
                    Download
                  </a>
                </Button>
                <ConfirmDialog
                  title="Backup wiederherstellen?"
                  description={`Möchtest du „${backup.filename}“ wirklich wiederherstellen? Alle aktuellen Daten werden überschrieben. Konten, die ein Admin gelöscht hat, bleiben gelöscht.`}
                  confirmLabel="Wiederherstellen"
                  onConfirm={() => handleRestore(backup.filename)}
                  trigger={
                    <Button variant="outline" size="sm">
                      <RotateCcw className="mr-2 h-4 w-4" />
                      Restore
                    </Button>
                  }
                />
                <ConfirmDialog
                  title="Backup löschen?"
                  description={`Möchtest du „${backup.filename}“ wirklich löschen? Das kann nicht rückgängig gemacht werden.`}
                  confirmLabel="Löschen"
                  onConfirm={() => handleDelete(backup.filename)}
                  trigger={
                    <Button
                      variant="destructive"
                      size="sm"
                      aria-label="Backup löschen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  }
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <UnusedImages />
    </>
  )
}

function restoreSummary(result: RestoreResult): string {
  const parts = [
    `${result.locationsRestored} Standorte`,
    `${result.itemsRestored} Items`,
    `${result.categoriesRestored} Kategorien`,
    `${result.changelogRestored} Änderungen`,
    result.searchDaysRestored === null
      ? "Suchstatistik unverändert (älteres Backup)"
      : `Suchstatistik für ${result.searchDaysRestored} Tage`,
    result.itemViewsRestored === null
      ? "keine Aufrufe (älteres Backup)"
      : `${result.itemViewsRestored} Einträge zu Aufrufen`,
    `${result.usersAdded} neue Benutzer`,
    ...(result.deletedUsersSkipped > 0
      ? [`${result.deletedUsersSkipped} gelöschte Konten ausgelassen`]
      : []),
    `${result.imagesRestored} Bilder`,
  ]
  return `Wiederherstellung erfolgreich: ${parts.join(", ")}`
}
