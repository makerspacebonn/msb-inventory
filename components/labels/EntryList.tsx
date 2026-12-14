import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import { PackageIcon, Trash2Icon } from "lucide-react"
import { type LabelEntry, useLabelSheet } from "@/src/context/LabelSheetContext"

/** The collected labels with their number of copies */
export function EntryList({ entries }: { entries: LabelEntry[] }) {
  const sheet = useLabelSheet()
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground border rounded-md border-dashed">
        <PackageIcon className="w-8 h-8 opacity-50" />
        <p>Noch keine Etiketten ausgewählt</p>
      </div>
    )
  }
  return (
    <ul aria-label="Etiketten" className="border rounded-md divide-y">
      {entries.map((entry) => (
        <li
          key={`${entry.kind}-${entry.id}`}
          className="flex items-center gap-2 p-2"
        >
          <Badge
            variant={entry.kind === "location" ? "secondary" : "outline"}
            className="font-normal"
          >
            {entry.kind === "location" ? "Ort" : "Item"}
          </Badge>
          <span className="flex-1 min-w-0 truncate">{entry.name}</span>
          <Input
            type="number"
            min={1}
            max={99}
            value={entry.copies}
            aria-label={`Anzahl für ${entry.name}`}
            onChange={(e) =>
              sheet.setCopies(entry.kind, entry.id, Number(e.target.value))
            }
            className="w-16"
          />
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${entry.name} entfernen`}
            onClick={() => sheet.remove(entry.kind, entry.id)}
          >
            <Trash2Icon className="w-4 h-4" />
          </Button>
        </li>
      ))}
    </ul>
  )
}
