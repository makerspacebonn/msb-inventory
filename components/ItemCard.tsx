import { StatusPills } from "@components/item/StatusPill"
import { Thumb } from "@components/Thumb"
import type { Item } from "@server/app/types"
import { Link, useRouteContext } from "@tanstack/react-router"
import { LayersIcon, MapPinIcon } from "lucide-react"
import type { ReactNode } from "react"
import { itemStatuses } from "@/src/lib/itemStatus"

// Matches the grid columns in ItemList, so the browser picks the smallest
// image that is still sharp at the tile's size
const TILE_SIZES =
  "(min-width: 1536px) 16vw, (min-width: 1280px) 20vw, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"

export function ItemCard({
  item,
  action,
}: {
  item: Item
  /** Shown below the name, e.g. a button to complete the item */
  action?: ReactNode
}) {
  const { seesLocations } = useRouteContext({ from: "__root__" })
  return (
    <div className="group">
      <Link
        to="/i/$itemId"
        params={{ itemId: item.id.toString() }}
        className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <div className="aspect-square overflow-hidden rounded-lg border bg-muted transition-shadow group-hover:shadow-md">
          {/* The name below already labels the link */}
          <Thumb
            folder="items"
            imagePath={item.imagePath}
            size="tile"
            sizes={TILE_SIZES}
            className="h-full rounded-none transition-transform group-hover:scale-105"
          />
        </div>
        <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug wrap-anywhere group-hover:underline">
          {item.name}
        </p>
      </Link>
      {item.locationName && (
        <p className="mt-0.5 flex items-center gap-1 truncate text-sm text-muted-foreground">
          <MapPinIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span className="truncate">{item.locationName}</span>
        </p>
      )}
      <StatusPills
        statuses={itemStatuses(item, seesLocations && !action)}
        consumable={item.consumable}
        className="mt-1"
      />
      {item.groups && item.groups.length > 0 && (
        <ul aria-label="Gruppen" className="mt-1 grid min-w-0">
          {item.groups.map((group) => (
            <li key={group.id} className="min-w-0">
              <Link
                to="/groups/$groupId"
                params={{ groupId: group.id.toString() }}
                className="flex min-h-11 min-w-0 items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
              >
                <LayersIcon className="size-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{group.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {action}
    </div>
  )
}
