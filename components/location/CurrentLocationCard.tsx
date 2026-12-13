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
}

// The location the user is currently in. Tapping the image enlarges it
// and shows where sublocations and items are marked.
export function CurrentLocationCard({
  location,
  markers,
  breadcrumb,
  actions,
  children,
}: CurrentLocationCardProps) {
  const [enlarged, setEnlarged] = useState(false)

  return (
    <div className="mb-4 p-3 border-2 rounded-lg space-y-3">
      {breadcrumb}
      <div className="flex flex-wrap items-center gap-3">
        {location.imagePath ? (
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
          <h2 className="text-xl font-bold">{location.name}</h2>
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
