import { ActionBarFrame } from "@components/ActionBar"
import { Button } from "@components/ui/button"
import { ChevronLeftIcon } from "lucide-react"
import { useState } from "react"
import {
  firstOpen,
  placeMarker,
  type ReviewMarker,
  removeMarker,
  toMarkerUpdates,
} from "@/src/lib/markerReview"
import type { Point } from "@/src/lib/markerTransform"
import type { MarkerUpdate } from "@/src/lib/markerUpdates"
import { openMarkers } from "@/src/lib/replaceImageFlow"
import { MarkerList, OpenMarkersAlert } from "./MarkerList"
import { NewPositions } from "./NewPositions"
import { OldPositions } from "./OldPositions"

/** The markers being checked, and which one is selected */
function useMarkerCheck(initial: ReviewMarker[]) {
  const [markers, setMarkers] = useState(initial)
  const [selectedKey, setSelectedKey] = useState(
    (firstOpen(initial) ?? initial[0])?.key,
  )

  /** Places the selected marker; markers without a place come one by one */
  const placeSelected = (position: Point) => {
    if (!selectedKey) return
    const next = placeMarker(markers, selectedKey, position)
    setMarkers(next)
    const nextOpen = firstOpen(next)
    if (nextOpen) setSelectedKey(nextOpen.key)
  }

  const move = (key: string, position: Point) =>
    setMarkers((current) => placeMarker(current, key, position))

  const remove = (key: string) => setMarkers(removeMarker(markers, key))

  return {
    markers,
    selectedKey,
    selected: markers.find((marker) => marker.key === selectedKey),
    open: openMarkers(markers),
    select: setSelectedKey,
    placeSelected,
    move,
    remove,
  }
}

/** Step 3: check where the markers go, with each one's old position in view */
export function CheckStep({
  oldImage,
  newImage,
  initial,
  confirmLabel,
  onSave,
  onBack,
}: {
  oldImage: string
  newImage: string
  initial: ReviewMarker[]
  /** What taking over the markers is called where the steps are used */
  confirmLabel: string
  onSave: (updates: MarkerUpdate[]) => void
  onBack: () => void
}) {
  const check = useMarkerCheck(initial)

  return (
    <>
      <div className="space-y-4 pb-6">
        {/* Stays the same for every marker: text changing its length would
          shift the image under a finger that's dragging */}
        <p>
          Wähle einen Marker, tippe dann auf die richtige Stelle im neuen Bild
          oder ziehe ihn dorthin.
        </p>

        <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
          <OldPositions
            oldImage={oldImage}
            markers={check.markers}
            selected={check.selected}
          />
          <NewPositions
            newImage={newImage}
            markers={check.markers}
            selected={check.selected}
            onTap={check.placeSelected}
            onSelect={check.select}
            onDrag={check.move}
          />
        </div>

        <OpenMarkersAlert open={check.open} />

        <MarkerList
          markers={check.markers}
          selectedKey={check.selectedKey}
          onSelect={check.select}
          onRemove={check.remove}
        />
      </div>
      <ActionBarFrame>
        <Button variant="outline" className="h-12 flex-1" onClick={onBack}>
          <ChevronLeftIcon className="h-4 w-4" />
          Zurück
        </Button>
        <Button
          className="h-12 flex-1"
          disabled={check.open.length > 0}
          onClick={() => onSave(toMarkerUpdates(check.markers))}
        >
          {confirmLabel}
        </Button>
      </ActionBarFrame>
    </>
  )
}
