import { MarkerBadge } from "@components/photo/MarkerBadge"
import { PhotoViewer } from "@components/photo/PhotoViewer"
import type { LocationWithImage } from "@server/app/types"
import { Link, useNavigate } from "@tanstack/react-router"
import { ChevronRightIcon } from "lucide-react"
import { type Ref, useEffect, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { imageUrl } from "@/src/lib/imageUrls"
import type { ExistingMarker } from "./LocationMarkers"

/**
 * The photo of a place, large, with what is marked on it (UX-077). A tap on
 * a marker names it and offers to open it; a tap on the photo opens it full
 * screen with zoom
 */
export function LocationPhotoMap({
  location,
  markers,
  selected,
  onSelect,
  ref,
}: {
  location: LocationWithImage
  markers: ExistingMarker[]
  /** The marker whose name is shown, by its key */
  selected: string | null
  onSelect: (key: string | null) => void
  ref?: Ref<HTMLElement>
}) {
  const mapRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const openMarker = ({ kind, id }: ExistingMarker) =>
    kind === "location"
      ? navigate({ to: "/locations", search: { id } })
      : navigate({ to: "/i/$itemId", params: { itemId: id.toString() } })
  // Known once loaded: the photo fills the width up to a height limit, so
  // the markers sit on the photo itself, also on a small one
  const [aspect, setAspect] = useState<number | null>(null)
  // Also when it loaded before the page came alive
  const measure = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) {
      setAspect(img.naturalWidth / img.naturalHeight)
    }
  }
  const chosen = markers.find(({ key }) => key === selected)
  useCloseOutside(mapRef, chosen !== undefined, () => onSelect(null))

  return (
    <figure ref={ref} className="scroll-mt-20">
      <div
        ref={mapRef}
        // The spacing check leaves these out: markers sit where things are
        data-photo-markers
        className="relative mx-auto w-full [--photo-height:60vh] md:[--photo-height:75vh]"
        style={
          aspect === null
            ? undefined
            : { maxWidth: `calc(var(--photo-height) * ${aspect})` }
        }
      >
        <PhotoViewer
          title={location.name}
          photos={[
            {
              folder: "locations",
              path: location.imagePath,
              alt: `Foto von ${location.name}`,
              spots: markers.map((marker) => ({
                ...marker,
                name: markerName(marker),
              })),
            },
          ]}
          onOpenSpot={({ key }) => {
            const marker = markers.find((each) => each.key === key)
            if (marker) openMarker(marker)
          }}
        >
          <button
            type="button"
            aria-label={`Foto von ${location.name} im Vollbild`}
            className="block w-full cursor-zoom-in rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <img
              src={imageUrl("locations", location.imagePath)}
              alt=""
              ref={measure}
              onLoad={(event) => measure(event.currentTarget)}
              className="block h-auto max-h-(--photo-height) w-full rounded-lg"
            />
          </button>
        </PhotoViewer>
        {markers.map((marker) => (
          <button
            key={marker.key}
            type="button"
            title={marker.label}
            aria-label={markerName(marker)}
            aria-expanded={marker.key === selected}
            className="touch-area absolute -translate-1/2"
            style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
            onClick={() =>
              onSelect(marker.key === selected ? null : marker.key)
            }
          >
            <MarkerBadge
              number={marker.number}
              highlighted={marker.key === selected}
            />
          </button>
        ))}
        {chosen && <MarkerBubble marker={chosen} />}
      </div>
      {markers.length > 0 && (
        <figcaption className="mt-2 text-center text-sm text-muted-foreground">
          Tippe auf eine Markierung, um zu sehen, was dort ist.
        </figcaption>
      )}
    </figure>
  )
}

/** "3 · Box 69" for a sublocation, "Item: Akku" for an item */
export function markerName({ number, label }: ExistingMarker): string {
  return number === undefined ? `Item: ${label}` : `${number} · ${label}`
}

/** The marker's name above it (below, near the top edge), leading there */
function MarkerBubble({ marker }: { marker: ExistingMarker }) {
  const below = marker.y < 20
  const content = (
    <>
      <span className="min-w-0 truncate">{markerName(marker)}</span>
      <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
    </>
  )
  const className =
    "flex min-h-11 max-w-[16rem] items-center gap-1 rounded-lg border bg-popover px-3 py-2 text-sm font-medium text-popover-foreground shadow-lg hover:bg-muted"
  return (
    <div
      className={cn(
        "absolute z-10",
        marker.x < 25
          ? "-translate-x-4"
          : marker.x > 75
            ? "-translate-x-[calc(100%-1rem)]"
            : "-translate-x-1/2",
        below ? "translate-y-6" : "-translate-y-[calc(100%+1.5rem)]",
      )}
      style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
    >
      {marker.kind === "location" ? (
        <Link to="/locations" search={{ id: marker.id }} className={className}>
          {content}
        </Link>
      ) : (
        <Link
          to="/i/$itemId"
          params={{ itemId: marker.id.toString() }}
          className={className}
        >
          {content}
        </Link>
      )}
    </div>
  )
}

/** Calls `close` on a tap outside `ref` or on Escape, while `open` */
function useCloseOutside(
  ref: React.RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
) {
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeRef.current()
    }
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [ref, open])
}
