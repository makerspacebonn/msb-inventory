import { ItemRows } from "@components/ItemRows"
import { Input } from "@components/ui/input"
import type { Item } from "@server/app/types"
import { SearchIcon } from "lucide-react"
import { useState } from "react"
import { FILTER_FROM, filterByText } from "@/src/lib/filterByText"

/**
 * The items at the shown place as rows (UX-078), narrowed by typing once
 * there are many. Nothing when the place only holds sublocations
 */
export function LocationItems({ items }: { items: Item[] }) {
  const [typed, setTyped] = useState("")
  if (items.length === 0) return null
  const shown = filterByText(items, typed)
  const narrowed = shown.length < items.length

  return (
    <section aria-labelledby="items-here" className="mb-8">
      <h2 id="items-here" className="mb-3 text-lg font-semibold">
        Items hier
        <span className="ml-2 text-sm font-normal text-muted-foreground">
          {narrowed ? `${shown.length} von ${items.length}` : items.length}
        </span>
      </h2>
      {items.length >= FILTER_FROM && (
        <div className="relative mb-3">
          <SearchIcon
            className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder="Items hier filtern …"
            aria-label="Items hier filtern"
            className="pl-9"
          />
        </div>
      )}
      {shown.length > 0 ? (
        <ItemRows items={shown} label="Items hier" inPlace />
      ) : (
        <p className="text-muted-foreground">Kein Item hier passt dazu.</p>
      )}
    </section>
  )
}
