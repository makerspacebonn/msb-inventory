import { Button } from "@components/ui/button"
import { TagIcon } from "lucide-react"
import { useLabelSheet } from "@/src/context/LabelSheetContext"

/** Starts or ends collecting labels while browsing item and location pages */
export function CollectingToggle() {
  const sheet = useLabelSheet()
  if (sheet.collecting) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-md border border-brand bg-brand-surface p-3 text-sm">
        <TagIcon className="w-4 h-4 shrink-0" />
        <p className="flex-1 min-w-48">
          Sammeln ist aktiv: Auf Item- und Ortsseiten gibt es jetzt „Auf den
          Etikettenbogen“.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => sheet.setCollecting(false)}
        >
          Sammeln beenden
        </Button>
      </div>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <Button
        variant="outline"
        size="sm"
        onClick={() => sheet.setCollecting(true)}
      >
        <TagIcon className="w-4 h-4 mr-1" />
        Beim Stöbern sammeln
      </Button>
      <span className="text-muted-foreground">
        oder hier suchen und hinzufügen
      </span>
    </div>
  )
}
