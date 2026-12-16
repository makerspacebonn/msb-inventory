import { MarkerBadge } from "@components/photo/MarkerBadge"
import { Thumb } from "@components/Thumb"
import type { Location } from "@server/app/types"
import { ChevronRightIcon, MapPinIcon } from "lucide-react"
import { locationSummary } from "@/src/lib/locationSummary"
import type { LocationContents } from "@/src/repositories/LocationRepository"

/**
 * Sublocations as rows with their photo and what they hold (UX-078); a
 * marked one carries its number and can show its marker on the photo
 */
export function SublocationRows({
  locations,
  contents,
  markerNumbers,
  onOpen,
  onShowOnPhoto,
}: {
  locations: Location[]
  contents: Record<number, LocationContents>
  markerNumbers?: Map<number, number>
  onOpen: (location: Location) => void
  onShowOnPhoto?: (location: Location) => void
}) {
  return (
    <ul
      aria-label="Unterorte"
      className="mb-8 overflow-hidden rounded-lg border bg-card"
    >
      {locations.map((location) => {
        const number = markerNumbers?.get(location.id)
        const holds = contents[location.id]
        return (
          <li
            key={location.id}
            className="relative flex items-center gap-3 border-t p-3 first:border-t-0 hover:bg-muted"
          >
            <span className="relative shrink-0">
              <Thumb
                folder="locations"
                imagePath={location.imagePath}
                size="md"
              />
              {number !== undefined && (
                <span className="pointer-events-none absolute -top-1.5 -left-1.5">
                  <MarkerBadge number={number} />
                </span>
              )}
            </span>
            <span className="grid min-w-0 flex-1 gap-0.5">
              {/* Covers the whole row */}
              <button
                type="button"
                className="text-left font-semibold leading-snug wrap-anywhere after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:rounded-lg focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50"
                onClick={() => onOpen(location)}
              >
                {location.name}
              </button>
              {holds && (
                <span className="text-sm text-muted-foreground">
                  {locationSummary(holds.sublocations, holds.items)}
                </span>
              )}
            </span>
            {number !== undefined && onShowOnPhoto ? (
              <button
                type="button"
                aria-label={`${location.name} auf dem Foto zeigen`}
                title="Auf dem Foto zeigen"
                className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full hover:bg-background"
                onClick={() => onShowOnPhoto(location)}
              >
                <MapPinIcon className="size-5" aria-hidden="true" />
              </button>
            ) : (
              <ChevronRightIcon
                className="size-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}
