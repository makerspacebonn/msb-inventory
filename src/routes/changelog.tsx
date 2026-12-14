import { ConfirmDialog } from "@components/ConfirmDialog"
import { ValueDiff } from "@components/changelog/ValueDiff"
import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { createFileRoute, Link, useRouter } from "@tanstack/react-router"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BoxIcon,
  ChevronDownIcon,
  ExternalLinkIcon,
  LayersIcon,
  Loader2Icon,
  MapPinIcon,
  ReplaceIcon,
  SettingsIcon,
  Undo2Icon,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import {
  checkUndoConflict,
  fetchChangelogPaginated,
  undoChange,
} from "@/src/actions/changelogActions"
import type {
  ChangelogEntryWithUser,
  ChangeType,
  EntityType,
  UndoResult,
} from "@/src/app/types"
import { useAuth } from "@/src/context/AuthContext"
import { requireLogin } from "@/src/lib/access"
import { changeAuthor } from "@/src/lib/changeAuthor"
import { type EntryGroup, groupEntries } from "@/src/lib/changelogGroups"
import { formatMoment } from "@/src/lib/formatMoment"
import { titleHead } from "@/src/lib/pageTitle"
import { showError } from "@/src/lib/showError"

export const Route = createFileRoute("/changelog")({
  component: ChangelogPage,
  // highlight: id of an entry to mark, e.g. when coming from "Konflikt anzeigen"
  validateSearch: (
    search: Record<string, unknown>,
  ): { page: number; highlight?: number } => ({
    page: Number(search.page) || 1,
    highlight: search.highlight ? Number(search.highlight) : undefined,
  }),
  beforeLoad: ({ context }) => requireLogin(context),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: async ({ deps }) => {
    return fetchChangelogPaginated({ data: { page: deps.page, pageSize: 50 } })
  },
  head: () => titleHead("Changelog"),
})

function ChangelogPage() {
  const data = Route.useLoaderData()
  const { page, highlight } = Route.useSearch()
  const router = useRouter()

  const goToPage = (newPage: number) => {
    router.navigate({
      to: "/changelog",
      search: { page: newPage },
    })
  }

  return (
    <div className="container mx-auto px-4 my-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Changelog</h1>
        <div className="text-sm text-muted-foreground">
          {data.total} Einträge insgesamt
        </div>
      </div>

      {data.items.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground">
          Keine Änderungen vorhanden
        </div>
      ) : (
        <>
          <div className="border rounded-lg overflow-hidden">
            {groupEntries(data.items).map((group) => (
              <ChangelogGroup
                key={group.main.id}
                group={group}
                highlight={highlight}
              />
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-center gap-4 mt-8">
            <Button
              variant="outline"
              onClick={() => goToPage(page - 1)}
              disabled={page <= 1}
            >
              <ArrowLeftIcon className="w-4 h-4 mr-2" />
              Zurück
            </Button>
            <span className="text-sm text-muted-foreground">
              Seite {page} von {data.totalPages}
            </span>
            <Button
              variant="outline"
              onClick={() => goToPage(page + 1)}
              disabled={page >= data.totalPages}
            >
              Weiter
              <ArrowRightIcon className="w-4 h-4 ml-2" />
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

/** An entry, with the others of the same action folded away below it */
function ChangelogGroup({
  group,
  highlight,
}: {
  group: EntryGroup<ChangelogEntryWithUser>
  highlight: number | undefined
}) {
  const { main, others } = group
  const [showOthers, setShowOthers] = useState(
    others.some((entry) => entry.id === highlight),
  )

  return (
    <div data-testid="changelog-group">
      <ChangelogEntryCard entry={main} isHighlighted={highlight === main.id} />
      {others.length > 0 && (
        <div className="border-b">
          <button
            type="button"
            aria-expanded={showOthers}
            className="flex min-h-11 w-full items-center gap-2 px-4 py-2 text-sm text-muted-foreground hover:bg-muted/50"
            onClick={() => setShowOthers(!showOthers)}
          >
            <ChevronDownIcon
              className={`h-4 w-4 transition-transform ${showOthers ? "rotate-180" : ""}`}
            />
            {others.length === 1
              ? "1 weitere Änderung dieser Aktion"
              : `${others.length} weitere Änderungen dieser Aktion`}
          </button>
          {showOthers && (
            <div className="border-t pl-4">
              {others.map((entry) => (
                <ChangelogEntryCard
                  key={entry.id}
                  entry={entry}
                  isHighlighted={highlight === entry.id}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

type UndoState =
  | { kind: "idle" | "checking" | "undoing" }
  | { kind: "blocked"; conflictId: number }

function undoneText({ action, undoneCount = 1 }: UndoResult): string {
  if (undoneCount > 1) return `${undoneCount} Änderungen rückgängig gemacht`
  return action === "deleted"
    ? "Eintrag gelöscht"
    : "Änderung rückgängig gemacht"
}

function ChangelogEntryCard({
  entry,
  isHighlighted,
}: {
  entry: ChangelogEntryWithUser
  isHighlighted: boolean
}) {
  const [undoState, setUndoState] = useState<UndoState>({ kind: "idle" })
  const busy = undoState.kind === "checking" || undoState.kind === "undoing"
  const [showConfirmDialog, setShowConfirmDialog] = useState(false)
  const [showDiff, setShowDiff] = useState(false)
  const router = useRouter()
  const { isAdmin } = useAuth()

  const handleUndoClick = () => {
    setShowConfirmDialog(true)
  }

  const handleConfirmUndo = async () => {
    setUndoState({ kind: "checking" })
    try {
      const check = await checkUndoConflict({ data: entry.id })
      if (check.kind === "possible") setUndoState({ kind: "undoing" })
      const outcome =
        check.kind === "blocked" ? check : await undoChange({ data: entry.id })
      if (outcome.kind === "blocked") {
        setUndoState(outcome)
        toast.error(outcome.message)
        return
      }
      setUndoState({ kind: "idle" })
      toast.success(undoneText(outcome))
      router.invalidate()
    } catch (error) {
      setUndoState({ kind: "idle" })
      showError(error, "Das konnte nicht rückgängig gemacht werden.")
      return false
    }
  }

  const getUndoDescription = () => {
    if (entry.groupSize > 1) {
      return `Diese Änderung gehört zu einer gemeinsamen Aktion: Alle ${entry.groupSize} Einträge werden zusammen rückgängig gemacht.`
    }
    const entityLabel = ENTITY_LABEL[entry.entityType]
    const entityName = entry.entityName || `#${entry.entityId}`
    switch (entry.changeType) {
      case "create":
        return `${entityLabel} "${entityName}" wird gelöscht.`
      case "update":
        return `Die Änderungen an ${entityLabel} "${entityName}" werden rückgängig gemacht.`
      case "delete":
        return `${entityLabel} "${entityName}" wird wiederhergestellt.`
      default:
        return "Diese Änderung wird rückgängig gemacht."
    }
  }

  const hasDiffData = entry.beforeValues || entry.afterValues
  const author = changeAuthor(entry.userId, entry.user?.name)

  return (
    <>
      <div
        className={`border-b transition-all ${isHighlighted ? "bg-blue-500/10" : ""}`}
        id={`changelog-${entry.id}`}
        data-testid="changelog-entry"
      >
        <div className="flex items-center hover:bg-muted/50">
          <button
            type="button"
            className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 py-1.5 px-2 text-left cursor-pointer"
            onClick={() => hasDiffData && setShowDiff(!showDiff)}
            aria-expanded={hasDiffData ? showDiff : undefined}
            aria-controls={
              hasDiffData ? `changelog-${entry.id}-diff` : undefined
            }
          >
            <ChangeTypeBadge type={entry.changeType} />
            <EntityTypeBadge type={entry.entityType} />
            {/* On phones, when and who go below the name */}
            <span className="flex min-w-0 flex-1 flex-col sm:flex-row sm:items-center sm:gap-1.5">
              <span className="font-medium text-sm truncate">
                {entry.entityName || `#${entry.entityId}`}
              </span>

              <span className="text-sm text-muted-foreground sm:ml-auto sm:shrink-0">
                {formatMoment(new Date(entry.changedAt))}
                {author && <> · {author}</>}
              </span>
            </span>

            {hasDiffData && (
              <ChevronDownIcon
                className={`w-3 h-3 text-muted-foreground transition-transform ${showDiff ? "rotate-180" : ""}`}
              />
            )}
          </button>
          {entry.entityExists && <EntityLink entry={entry} />}
        </div>

        {showDiff && hasDiffData && (
          <div
            id={`changelog-${entry.id}-diff`}
            data-testid="changelog-diff"
            className="px-2 pb-2 pt-1 border-t bg-muted/30"
          >
            <ValueDiff
              changeType={entry.changeType}
              beforeValues={entry.beforeValues}
              afterValues={entry.afterValues}
              changedFields={entry.changedFields}
            />
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-border/50">
              {undoState.kind === "blocked" && (
                <Link
                  to="/changelog"
                  search={{ page: 1, highlight: undoState.conflictId }}
                  className="touch-area text-sm text-brand-text hover:underline"
                >
                  Konflikt anzeigen
                </Link>
              )}
              {isAdmin && (
                <Button
                  variant="outline"
                  size="sm"
                  className="ml-auto"
                  onClick={handleUndoClick}
                  disabled={busy}
                >
                  {busy ? (
                    <Loader2Icon className="w-3 h-3 mr-1 animate-spin" />
                  ) : (
                    <Undo2Icon className="w-3 h-3 mr-1" />
                  )}
                  Rückgängig
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        title="Änderung rückgängig machen?"
        description={getUndoDescription()}
        confirmLabel="Ja, rückgängig machen"
        onConfirm={handleConfirmUndo}
        open={showConfirmDialog}
        onOpenChange={setShowConfirmDialog}
      />
    </>
  )
}

/** An icon that opens the page of the changed item, location or group */
function EntityLink({ entry }: { entry: ChangelogEntryWithUser }) {
  const id = String(entry.entityId)
  const className =
    "grid size-11 shrink-0 place-items-center rounded text-muted-foreground hover:text-foreground hover:bg-muted"
  const label = `${entry.entityName || `#${id}`} öffnen`
  const icon = <ExternalLinkIcon className="w-4 h-4" aria-hidden="true" />
  const linkProps = { className, "aria-label": label, title: label }
  switch (entry.entityType) {
    case "item":
      return (
        <Link to="/i/$itemId" params={{ itemId: id }} {...linkProps}>
          {icon}
        </Link>
      )
    case "location":
      return (
        <Link to="/l/$locationId" params={{ locationId: id }} {...linkProps}>
          {icon}
        </Link>
      )
    case "itemGroup":
      return (
        <Link to="/groups/$groupId" params={{ groupId: id }} {...linkProps}>
          {icon}
        </Link>
      )
    case "settings":
    case "searchSynonym":
      return (
        <Link to="/settings" {...linkProps}>
          {icon}
        </Link>
      )
    default:
      return entry.entityType satisfies never
  }
}

function ChangeTypeBadge({ type }: { type: ChangeType }) {
  const config = {
    create: {
      label: "+",
      text: "Erstellt",
      className:
        "bg-green-500/20 text-green-600 dark:text-green-400 border-green-500/30",
    },
    update: {
      label: "~",
      text: "Geändert",
      className:
        "bg-blue-500/20 text-blue-600 dark:text-blue-400 border-blue-500/30",
    },
    delete: {
      label: "−",
      text: "Gelöscht",
      className:
        "bg-red-500/20 text-red-600 dark:text-red-400 border-red-500/30",
    },
  }

  const { label, text, className } = config[type] || {
    label: "?",
    text: "Unbekannt",
    className: "bg-gray-500/20",
  }

  return (
    <Badge
      variant="outline"
      className={`${className} px-1.5 py-0 text-sm font-mono`}
    >
      <span aria-hidden="true">{label}</span>
      <span className="sr-only">{text}</span>
    </Badge>
  )
}

const ENTITY_LABEL: Record<EntityType, string> = {
  item: "Item",
  location: "Location",
  itemGroup: "Gruppe",
  settings: "Einstellungen",
  searchSynonym: "Synonyme",
}

const ENTITY_ICON: Record<EntityType, typeof BoxIcon> = {
  item: BoxIcon,
  location: MapPinIcon,
  itemGroup: LayersIcon,
  settings: SettingsIcon,
  searchSynonym: ReplaceIcon,
}

function EntityTypeBadge({ type }: { type: EntityType }) {
  const Icon = ENTITY_ICON[type] ?? BoxIcon
  const text = ENTITY_LABEL[type] ?? "Item"

  return (
    <span className="text-muted-foreground">
      <Icon className="w-4 h-4" aria-hidden="true" />
      <span className="sr-only">{text}</span>
    </span>
  )
}
