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
  // The chain starts with the innermost location
  const [inner, ...outer] = chain
  if (inner === undefined) {
    return <LocationEmpty itemId={item.id} canAdd={canEdit} />
  }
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
          <PhotoCaption location={inner} />
          {canEdit && <ChangeLocationOnPhoto itemId={item.id} />}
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

/**
 * The innermost location's name on its photo (UX-056): a small label, so it
 * covers little of the photo, in a tap area of the touch size around it
 */
function PhotoCaption({ location }: { location: Location }) {
  return (
    <Link
      to="/locations"
      search={{ id: location.id }}
      className="group absolute bottom-0 left-0 flex min-h-11 max-w-full items-end p-1.5"
    >
      <span className="flex min-w-0 items-center gap-0.5 rounded-md bg-black/70 py-0.5 pr-1 pl-2 text-sm font-semibold text-white group-hover:bg-black/90">
        <span className="truncate">{location.name}</span>
        <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
      </span>
    </Link>
  )
}

/** Changing the location, small on the photo with a tap area of touch size */
function ChangeLocationOnPhoto({ itemId }: { itemId: number }) {
  return (
    <Link
      to="/items/$itemId/location/add"
      params={{ itemId: itemId.toString() }}
      aria-label="Ort ändern"
      className="group absolute top-0 left-0 grid size-11 place-items-center"
    >
      <span className="grid size-8 place-items-center rounded-full bg-black/65 text-white group-hover:bg-black/80">
        <PencilIcon className="size-3.5" aria-hidden="true" />
      </span>
    </Link>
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
