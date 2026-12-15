import { PlacePath } from "@components/item/PlacePath"
import { StatusPills } from "@components/item/StatusPill"
import { Thumb } from "@components/Thumb"
import { Link, useRouteContext } from "@tanstack/react-router"
import { LayersIcon } from "lucide-react"
import type { ReactNode } from "react"
import type { Item } from "@/src/app/types"
import { itemStatuses } from "@/src/lib/itemStatus"
import { placeText } from "@/src/lib/searchResultsText"

// Search results as rows (UX-072): on a phone a large photo beside name,
// place and status; on a computer columns with a head row. The name's link
// covers the whole row

const COLUMNS =
  "md:grid-cols-[8rem_minmax(0,5fr)_minmax(0,4fr)_9rem] md:items-center md:gap-4"

// The photo's width on a phone and on a computer, so the browser picks an
// image that is sharp at that size
const THUMB_SIZES = "(min-width: 768px) 128px, 96px"

export function ItemRows({
  items,
  renderAction,
}: {
  items: Item[]
  /** Shown in the place's spot, e.g. to assign a location */
  renderAction?: (item: Item) => ReactNode
}) {
  const { seesLocations } = useRouteContext({ from: "__root__" })
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div
        aria-hidden="true"
        className={`hidden bg-muted px-4 py-2 text-sm font-semibold text-muted-foreground md:grid ${COLUMNS}`}
      >
        <span />
        <span>Item</span>
        <span>{seesLocations && "Ort"}</span>
        <span>Zustand</span>
      </div>
      <ul aria-label="Ergebnisse">
        {items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            seesLocations={seesLocations}
            action={renderAction?.(item)}
          />
        ))}
      </ul>
    </div>
  )
}

function ItemRow({
  item,
  seesLocations,
  action,
}: {
  item: Item
  seesLocations: boolean
  action: ReactNode
}) {
  const place = placeText(item.locationName, item.locationPath)
  // The action takes the place of "Kein Ort"
  const statuses = itemStatuses(item, seesLocations && !action)
  return (
    <li
      className={`relative grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3 gap-y-1 border-t p-3 first:border-t-0 hover:bg-muted md:px-4 md:py-2 ${COLUMNS}`}
    >
      <span className="row-span-3 size-24 overflow-hidden rounded-lg border md:row-span-1 md:size-32">
        <Thumb
          folder="items"
          imagePath={item.imagePath}
          size="tile"
          sizes={THUMB_SIZES}
          className="h-full rounded-none"
        />
      </span>
      <span className="grid min-w-0 gap-1">
        <Link
          to="/i/$itemId"
          params={{ itemId: item.id.toString() }}
          className="line-clamp-2 font-semibold leading-snug wrap-anywhere after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
        >
          {item.name}
        </Link>
        <Groups item={item} />
      </span>
      <span className="min-w-0">
        {place && (
          <PlacePath place={place} className="text-sm text-muted-foreground" />
        )}
        {action && <span className="relative z-10">{action}</span>}
      </span>
      <StatusPills statuses={statuses} />
    </li>
  )
}

/** The groups an item is in, as links above the row's own link (UX-039) */
function Groups({ item }: { item: Item }) {
  if (!item.groups?.length) return null
  return (
    <ul aria-label="Gruppen" className="relative z-10 flex flex-wrap gap-x-3">
      {item.groups.map((group) => (
        <li key={group.id} className="min-w-0">
          <Link
            to="/groups/$groupId"
            params={{ groupId: group.id.toString() }}
            className="flex min-h-11 min-w-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline md:min-h-6"
          >
            <LayersIcon className="size-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{group.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
