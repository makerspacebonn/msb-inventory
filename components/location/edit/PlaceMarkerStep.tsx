import {
  collectMarkers,
  type MarkerPosition,
  MarkerStep,
} from "@components/location/LocationMarkers"
import type { LocationWithImage, ParentLocationMarker } from "@server/app/types"
import type { LocationView } from "./useMoveLocation"

/** Step: mark the position of the edited location on the chosen parent */
export function PlaceMarkerStep({
  view,
  target,
  editedId,
  name,
  initialPosition,
  onConfirm,
  onCancel,
}: {
  view: LocationView
  target: LocationWithImage
  editedId: number | undefined
  name: string // shown in the description
  initialPosition: ParentLocationMarker | null
  onConfirm: (marker: MarkerPosition | null) => void
  onCancel: () => void
}) {
  return (
    <MarkerStep
      location={target}
      // Everything else at the parent, without the edited location
      markers={collectMarkers(
        view.childLocations.filter((l) => l.id !== editedId),
        view.items,
      )}
      description={`Klicke auf das Bild, um die Position von "${name}" in "${target.name}" zu markieren.`}
      initialPosition={initialPosition}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
