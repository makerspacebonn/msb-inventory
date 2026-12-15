import { Thumb } from "@components/Thumb"
import { Link } from "@tanstack/react-router"
import { MapPinIcon, PackageXIcon, SearchXIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Item } from "@/src/app/types"
import { placeText } from "@/src/lib/searchResultsText"

/** The id of a result row, for the field's `aria-activedescendant` */
export const resultId = (listId: string, index: number) => `${listId}-${index}`

/**
 * The instant results as a listbox the search field steers with the arrow
 * keys (UX-071). Each row is a link, so it opens with a tap or a click
 */
export function SearchResultList({
  id,
  items,
  activeIndex,
  replace,
  onOpen,
}: {
  id: string
  items: Item[]
  /** The row the arrow keys are on; -1: none */
  activeIndex: number
  /** Replace the current history entry (the full-screen search) */
  replace: boolean
  onOpen: (item: Item) => void
}) {
  return (
    <div id={id} role="listbox" aria-label="Suchergebnisse">
      {items.map((item, index) => (
        <Link
          key={item.id}
          id={resultId(id, index)}
          role="option"
          aria-selected={index === activeIndex}
          to="/i/$itemId"
          params={{ itemId: item.id.toString() }}
          replace={replace}
          onClick={() => onOpen(item)}
          className={cn(
            "flex min-h-14 items-center gap-3 px-3 py-2 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
            index === activeIndex && "bg-muted",
          )}
        >
          <Thumb folder="items" imagePath={item.imagePath} size="sm" />
          <ResultText item={item} />
        </Link>
      ))}
    </div>
  )
}

/** Name, where it is, and whether it's missing or used up */
function ResultText({ item }: { item: Item }) {
  const place = placeText(item.locationName, item.locationPath)
  return (
    <span className="grid min-w-0 flex-1">
      <span className="truncate font-medium">{item.name}</span>
      {place && (
        <span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
          <MapPinIcon className="size-3 shrink-0" aria-hidden="true" />
          {/* Cut from the left: the innermost place matters most */}
          <span className="min-w-0 truncate text-left [direction:rtl]">
            <span dir="ltr" className="[unicode-bidi:isolate]">
              {place}
            </span>
          </span>
        </span>
      )}
      {(item.missingSince || item.usedUpSince) && (
        <span className="flex gap-3 text-sm font-medium text-warning">
          {item.missingSince && (
            <span className="flex items-center gap-1">
              <SearchXIcon className="size-3" aria-hidden="true" />
              Vermisst
            </span>
          )}
          {item.usedUpSince && (
            <span className="flex items-center gap-1">
              <PackageXIcon className="size-3" aria-hidden="true" />
              Leer
            </span>
          )}
        </span>
      )}
    </span>
  )
}
