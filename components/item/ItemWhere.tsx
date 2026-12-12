import { LocationEmpty } from "@components/location/LocationEmpty"
import { PhotoViewer } from "@components/photo/PhotoViewer"
import type { Item, Location } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import {
  ChevronRightIcon,
  CircleIcon,
  MapPinIcon,
  PencilIcon,
} from "lucide-react"
import { type MouseEvent, useRef, useState } from "react"
import { cropAround, type Percent } from "@/src/lib/cropAround"
import { imageUrl, responsiveImage } from "@/src/lib/imageUrls"
import { WholeWay } from "./WholeWay"

const FRAME = 4 / 3

/**
 * Where the item is (UX-044): the photo of its innermost location with the
 * marker, and the outer locations as a small strip from the building inwards
 */
export function ItemWhere({ item, canEdit }: { item: Item; canEdit: boolean }) {
  const chain = item.locationChain ?? []
  if (chain.length === 0) {
    return <LocationEmpty itemId={item.id} canAdd={canEdit} />
  }
  // The chain starts with the innermost location
  const [inner, ...outer] = chain
  const way = [...outer].reverse()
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
      {way.length > 0 && <WayThere way={way} item={item} />}
    </section>
  )
}

/** The cropped location photo, opening full screen with its marker (UX-045) */
function LocationPhoto({
  imagePath,
  name,
  marker,
  faded,
}: {
  imagePath: string
  name: string
  marker?: Percent
  /** For a missing item: it was here, it isn't now */
  faded: boolean
}) {
  return (
    <PhotoViewer
      title={name}
      photos={[
        {
          folder: "locations",
          path: imagePath,
          alt: `Foto von ${name}`,
          marker,
        },
      ]}
    >
      <button
        type="button"
        aria-label={`Foto von ${name} im Vollbild`}
        className={`block w-full cursor-zoom-in ${faded ? "opacity-60" : ""} focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring`}
      >
        <CroppedPhoto imagePath={imagePath} name={name} marker={marker} />
      </button>
    </PhotoViewer>
  )
}

/**
 * The location photo fills a 4:3 frame, cropped so the marker is as close to
 * the middle as possible
 */
function CroppedPhoto({
  imagePath,
  name,
  marker,
}: {
  imagePath: string
  name: string
  marker?: Percent
}) {
  // Known once loaded; until then the photo is centred and the marker waits
  const [aspect, setAspect] = useState<number | null>(null)
  const measure = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) {
      setAspect(img.naturalWidth / img.naturalHeight)
    }
  }
  const crop = aspect === null ? null : cropAround(aspect, FRAME, marker)
  return (
    <div className="relative aspect-4/3 w-full overflow-hidden">
      <img
        ref={measure}
        onLoad={(event) => measure(event.currentTarget)}
        className={crop ? "absolute max-w-none" : "size-full object-cover"}
        style={
          crop
            ? {
                left: `${crop.photo.left}%`,
                top: `${crop.photo.top}%`,
                width: `${crop.photo.width}%`,
                height: `${crop.photo.height}%`,
              }
            : undefined
        }
        {...responsiveImage(
          "locations",
          imagePath,
          "(min-width: 544px) 512px, 100vw",
        )}
        alt={`Foto von ${name}`}
      />
      {crop && marker && (
        <CircleIcon
          className="absolute size-8 text-brand drop-shadow-[0_0_2px_white]"
          strokeWidth={3}
          aria-hidden="true"
          style={{
            top: `calc(${crop.marker.y}% - 1rem)`,
            left: `calc(${crop.marker.x}% - 1rem)`,
          }}
        />
      )}
    </div>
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

/**
 * The outer locations, outermost first; each opens the whole way at that
 * step (UX-046)
 */
function WayThere({ way, item }: { way: Location[]; item: Item }) {
  const [at, setAt] = useState<number | "start" | null>(null)
  // Focus returns to the button that opened the whole way
  const opener = useRef<HTMLButtonElement | null>(null)
  const open =
    (step: number | "start") => (event: MouseEvent<HTMLButtonElement>) => {
      opener.current = event.currentTarget
      setAt(step)
    }
  return (
    <div className="px-3 pb-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Weg dorthin</p>
        <button
          type="button"
          onClick={open("start")}
          className="flex min-h-11 items-center gap-0.5 text-sm font-semibold text-brand-text hover:underline"
        >
          Ganzen Weg zeigen
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </button>
      </div>
      <ol className="flex gap-2 overflow-x-auto">
        {way.map((location) => (
          <li key={location.id} className="w-[calc((100%-1.5rem)/4)] shrink-0">
            <button
              type="button"
              onClick={open(location.id)}
              aria-label={`${location.name} auf dem Weg zeigen`}
              className="block w-full rounded-lg text-center text-sm hover:underline"
            >
              {location.imagePath ? (
                <img
                  src={imageUrl("locations", location.imagePath, "s")}
                  alt=""
                  loading="lazy"
                  className="mb-1 aspect-square w-full rounded-lg bg-black object-cover"
                />
              ) : (
                <span
                  className="mb-1 flex aspect-square w-full items-center justify-center rounded-lg bg-muted text-muted-foreground"
                  aria-hidden="true"
                >
                  <MapPinIcon className="size-6" />
                </span>
              )}
              <span className="line-clamp-2 block hyphens-auto wrap-break-word">
                {location.name}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <WholeWay
        item={item}
        at={at}
        onClose={() => {
          setAt(null)
          opener.current?.focus()
        }}
      />
    </div>
  )
}
