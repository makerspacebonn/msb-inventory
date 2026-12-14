import { SearchStatus } from "@components/SearchStatus"
import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import { ListTreeIcon, PackageIcon, PlusIcon } from "lucide-react"
import { useState } from "react"
import { searchItems } from "@/src/actions/itemActions"
import { searchLocations } from "@/src/actions/locationActions"
import { useLabelSheet } from "@/src/context/LabelSheetContext"
import { useSearch } from "@/src/hooks/useSearch"
import { addItemsInLocation, addLocationSubtree } from "./LabelSheetButtons"

/** Search for items and locations and add them to the label list */
export function AddEntries() {
  const sheet = useLabelSheet()
  const [query, setQuery] = useState("")
  const search = useSearch(query, async (q) => {
    const [items, locations] = await Promise.all([
      searchItems({ data: q }),
      searchLocations({ data: q }),
    ])
    return { items: items.slice(0, 8), locations: locations.slice(0, 8) }
  })
  const results = search.kind === "found" ? search.results : null

  return (
    <div className="space-y-2">
      <Input
        type="search"
        placeholder="Items und Orte suchen …"
        aria-label="Items und Orte für Etiketten suchen"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <SearchStatus search={search} />
      {results && (
        <ul
          aria-label="Suchergebnisse"
          className="border rounded-md divide-y max-h-80 overflow-y-auto"
        >
          {results.locations.map((location) => (
            <li key={`l${location.id}`} className="flex items-center gap-2 p-2">
              <Badge variant="secondary" className="font-normal">
                Ort
              </Badge>
              <span className="flex-1 min-w-0 truncate" title={location.path}>
                {location.name}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={sheet.has("location", location.id)}
                aria-label={`${location.name} hinzufügen`}
                onClick={() =>
                  sheet.add([
                    { kind: "location", id: location.id, name: location.name },
                  ])
                }
              >
                <PlusIcon className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${location.name} mit Unterorten hinzufügen`}
                title="Mit Unterorten"
                onClick={() => addLocationSubtree(location.id, sheet.add)}
              >
                <ListTreeIcon className="w-4 h-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Alle Items in ${location.name} hinzufügen`}
                title="Alle Items darin (auch in Unterorten)"
                onClick={() => addItemsInLocation(location.id, sheet.add)}
              >
                <PackageIcon className="w-4 h-4" />
              </Button>
            </li>
          ))}
          {results.items.map((item) => (
            <li key={`i${item.id}`} className="flex items-center gap-2 p-2">
              <Badge variant="outline" className="font-normal">
                Item
              </Badge>
              <span className="flex-1 min-w-0 truncate">{item.name}</span>
              <Button
                variant="ghost"
                size="sm"
                disabled={sheet.has("item", item.id)}
                aria-label={`${item.name} hinzufügen`}
                onClick={() =>
                  sheet.add([{ kind: "item", id: item.id, name: item.name }])
                }
              >
                <PlusIcon className="w-4 h-4" />
              </Button>
            </li>
          ))}
          {results.items.length + results.locations.length === 0 && (
            <li className="p-3 text-sm text-muted-foreground">
              Nichts gefunden
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
