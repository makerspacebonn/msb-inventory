import { LocationEmpty } from "@components/location/LocationEmpty"
import { LocationNeedsLogin } from "@components/location/LocationNeedsLogin"
import { WayThere } from "@components/way/WayThere"
import type { Item, Location } from "@server/app/types"
import { Link, useRouteContext } from "@tanstack/react-router"
import { ChevronRightIcon, MapPinIcon, PencilIcon } from "lucide-react"
import { LocationPhoto } from "./LocationPhoto"

/**
 * Where the item is (UX-044): the photo of its innermost location with the
 * marker, and the outer locations as a small strip from the building inwards
 */
export function ItemWhere({ item, canEdit }: { item: Item; canEdit: boolean }) {
  const { seesLocations } = useRouteContext({ from: "__root__" })
  const chain = item.locationChain ?? []
  if (!seesLocations) return <LocationNeedsLogin />
  if (chain.length === 0) {
    return <LocationEmpty itemId={item.id} canAdd={canEdit} />
  }
  // The chain starts with the innermost location
  const [inner, ...outer] = chain
  const way = [...chain].reverse()
  // A missing item isn't where the photo shows; it was there last (UX-047)
  const missing = item.missingSince !== null

  return (
    <section
      aria-labelledby="item-where"
      className="overflow-hidden rounded-2xl border bg-card"
    >
      {missing ? (
        <h2 id="item-where" className="px-4 pt-2.5 pb-2 text-sm font-semibold">
          Zuletzt hier gesehen
        </h2>
      ) : (
        <h2 id="item-where" className="sr-only">
          Wo finde ich es?
        </h2>
      )}
      {inner.imagePath ? (
        <div className="relative bg-muted">
          <LocationPhoto
            imagePath={inner.imagePath}
            name={inner.name}
            marker={item.parentLocationMarker ?? undefined}
            faded={missing}
          />
          <LocationName
            location={inner}
            className="absolute bottom-2.5 left-2.5 max-w-[calc(100%-1.25rem)] rounded-lg bg-black/75 px-3 text-white hover:bg-black/90"
          />
          {canEdit && (
            <ChangeLocation
              itemId={item.id}
              className="absolute top-2 left-2 rounded-full bg-black/65 text-white hover:bg-black/80"
            />
          )}
        </div>
      ) : (
        // Without a photo the name is all there is to show
        <div className="flex items-center gap-2 border-b p-2 pl-4">
          <MapPinIcon
            className="size-5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <LocationName
            location={inner}
            className="min-w-0 flex-1 hover:underline"
          />
          {canEdit && (
            <ChangeLocation
              itemId={item.id}
              className="rounded-lg bg-muted hover:bg-accent"
            />
          )}
        </div>
      )}
      {missing && (
        <p className="border-b px-4 py-2.5 text-sm text-muted-foreground">
          Hier lag es zuletzt. Schau auch in der Nähe.
        </p>
      )}
      {outer.length > 0 && (
        <WayThere
          way={way}
          target={item}
          title="Weg zum Item"
          innermostShownAbove
        />
      )}
    </section>
  )
}

/** The innermost location's name, opening its page */
function LocationName({
  location,
  className,
}: {
  location: Location
  className: string
}) {
  return (
    <Link
      to="/locations"
      search={{ id: location.id }}
      className={`flex min-h-11 items-center gap-1 text-lg font-bold ${className}`}
    >
      <span className="truncate">{location.name}</span>
      <ChevronRightIcon className="size-5 shrink-0" aria-hidden="true" />
    </Link>
  )
}

function ChangeLocation({
  itemId,
  className,
}: {
  itemId: number
  className: string
}) {
  return (
    <Link
      to="/items/$itemId/location/add"
      params={{ itemId: itemId.toString() }}
      aria-label="Ort ändern"
      className={`grid size-11 shrink-0 place-items-center ${className}`}
    >
      <PencilIcon className="size-4" aria-hidden="true" />
    </Link>
  )
}
