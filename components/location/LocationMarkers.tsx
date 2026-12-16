import { MarkerRing } from "@components/photo/MarkerRing"
import { Button } from "@components/ui/button"
import type { Item, Location, LocationWithImage } from "@server/app/types"
import { CheckIcon, ChevronLeftIcon } from "lucide-react"
import { useState } from "react"
import { imageUrl } from "@/src/lib/imageUrls"
import type { MarkerOwner } from "@/src/lib/markerUpdates"
import { PlacementSurface } from "./PlacementSurface"

export type MarkerPosition = { x: number; y: number }

export type ExistingMarker = MarkerPosition &
  MarkerOwner & {
    key: string
    label: string
    /** Sublocations are numbered in list order, the same on their tile (UX-077) */
    number?: number
  }

// Collects the markers that already sit on a location image:
// its sublocations and the items stored there
export function collectMarkers(
  childLocations: Location[],
  items: Item[],
): ExistingMarker[] {
  const markers: ExistingMarker[] = []
  for (const location of childLocations) {
    if (location.parentLocationMarker) {
      const { x, y } = location.parentLocationMarker
      markers.push({
        key: `l${location.id}`,
        kind: "location",
        id: location.id,
        label: location.name,
        number: markers.length + 1,
        x,
        y,
      })
    }
  }
  for (const item of items) {
    if (item.parentLocationMarker) {
      const { x, y } = item.parentLocationMarker
      markers.push({
        key: `i${item.id}`,
        kind: "item",
        id: item.id,
        label: item.name,
        x,
        y,
      })
    }
  }
  return markers
}

function MarkerDots({ markers }: { markers: ExistingMarker[] }) {
  return markers.map((marker) => (
    <div
      key={marker.key}
      title={marker.label}
      className="absolute w-3 h-3 rounded-full bg-white/60 border border-gray-900/60 pointer-events-none"
      style={{
        left: `${marker.x}%`,
        top: `${marker.y}%`,
        transform: "translate(-50%, -50%)",
      }}
    />
  ))
}

// Location image with the existing markers shown as faint dots
export function LocationImageWithMarkers({
  location,
  markers,
}: {
  location: LocationWithImage
  markers: ExistingMarker[]
}) {
  return (
    <div className="relative w-full">
      <img
        src={imageUrl("locations", location.imagePath)}
        alt={location.name}
        className="w-full rounded-lg"
      />
      <MarkerDots markers={markers} />
    </div>
  )
}

function LocationMarkerPicker({
  location,
  markers,
  markerPosition,
  onChange,
}: {
  location: LocationWithImage
  markers: ExistingMarker[]
  markerPosition: MarkerPosition | null
  onChange: (position: MarkerPosition) => void
}) {
  return (
    <PlacementSurface
      src={imageUrl("locations", location.imagePath)}
      label={location.name}
      onPlace={onChange}
      at={markerPosition}
    >
      <MarkerDots markers={markers} />
      {markerPosition && (
        <MarkerRing
          testId="placed-marker"
          at={{ left: `${markerPosition.x}%`, top: `${markerPosition.y}%` }}
        />
      )}
    </PlacementSurface>
  )
}

// Full-page step: mark the position of something on a location image.
// Only used for locations that have an image.
export function MarkerStep({
  location,
  markers,
  description,
  initialPosition = null,
  onConfirm,
  onCancel,
}: {
  location: LocationWithImage
  markers: ExistingMarker[]
  description: string
  initialPosition?: MarkerPosition | null // e.g. the marker being changed
  onConfirm: (marker: MarkerPosition | null) => void
  onCancel: () => void
}) {
  const [markerPosition, setMarkerPosition] = useState<MarkerPosition | null>(
    initialPosition,
  )

  return (
    <div className="max-w-128 mx-auto p-4">
      <h1 className="text-2xl font-bold mb-6">Position markieren</h1>
      <p className="text-muted-foreground mb-4">{description}</p>

      <div className="flex items-center gap-2 mb-4">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <ChevronLeftIcon className="w-4 h-4 mr-1" />
          Zurück
        </Button>
      </div>

      <LocationMarkerPicker
        location={location}
        markers={markers}
        markerPosition={markerPosition}
        onChange={setMarkerPosition}
      />

      <div className="mt-4 flex gap-2">
        <Button
          onClick={() => onConfirm(markerPosition)}
          disabled={!markerPosition}
        >
          <CheckIcon className="w-4 h-4 mr-1" />
          Speichern
        </Button>
        <Button variant="outline" onClick={() => onConfirm(null)}>
          Ohne Markierung speichern
        </Button>
      </div>
    </div>
  )
}
