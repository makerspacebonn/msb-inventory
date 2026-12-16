import { Thumb } from "@components/Thumb"
import type { Location } from "@server/app/types"
import { hasImage } from "@server/app/types"
import { type ReactNode, useState } from "react"
import {
  type ExistingMarker,
  LocationImageWithMarkers,
} from "./LocationMarkers"

type CurrentLocationCardProps = {
  location: Location
  markers: ExistingMarker[]
  breadcrumb?: ReactNode // path to the parent, shown above the name
  actions?: ReactNode // small buttons next to the name
  children?: ReactNode // main action below, e.g. "Hier ablegen"
  /** The page's own heading on the location page, else a section's */
  headingLevel?: 1 | 2
  /** What it holds, "10 Unterorte · 7 Items" (UX-075) */
  summary?: string
  /** The photo as a small, enlargeable image; off where it is shown large */
  thumb?: boolean
}

// The location the user is currently in. Tapping the image enlarges it
// and shows where sublocations and items are marked.
export function CurrentLocationCard({
  location,
  markers,
  breadcrumb,
  actions,
  children,
  headingLevel = 2,
  summary,
  thumb = true,
}: CurrentLocationCardProps) {
  const [enlarged, setEnlarged] = useState(false)
  const Heading = headingLevel === 1 ? "h1" : "h2"

  return (
    <div className="mb-4 p-3 border-2 rounded-lg space-y-3">
      {breadcrumb}
      <div className="flex flex-wrap items-center gap-3">
        {!thumb ? null : location.imagePath ? (
          <button
            type="button"
            className="flex-shrink-0"
            onClick={() => setEnlarged(!enlarged)}
            aria-label={enlarged ? "Bild verkleinern" : "Bild vergrößern"}
          >
            <Thumb
              folder="locations"
              imagePath={location.imagePath}
              size="md"
              alt={location.name}
            />
          </button>
        ) : (
          <Thumb folder="locations" imagePath={null} size="md" />
        )}
        <div className="flex-1 min-w-0">
          <Heading className="text-xl font-bold wrap-anywhere">
            {location.name}
          </Heading>
          {summary && (
            <p className="text-sm text-muted-foreground">{summary}</p>
          )}
          {location.description && (
            <p className="text-sm text-muted-foreground">
              {location.description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>

      {enlarged && hasImage(location) && (
        <button
          type="button"
          className="block w-full"
          onClick={() => setEnlarged(false)}
        >
          <LocationImageWithMarkers location={location} markers={markers} />
        </button>
      )}

      {children}
    </div>
  )
}
