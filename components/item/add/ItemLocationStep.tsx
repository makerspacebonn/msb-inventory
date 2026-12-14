import {
  ItemLocationPicker,
  type LocationView,
} from "@components/location/ItemLocationPicker"
import type { MarkerPosition } from "@components/location/LocationMarkers"
import { Button } from "@components/ui/button"
import type { Location } from "@server/app/types"
import { Loader2Icon } from "lucide-react"

/**
 * The step after the form for a new item: choosing where it is, or saving
 * it without a location. Shows a spinner until the locations are loaded
 */
export function ItemLocationStep({
  view,
  item,
  isOpening,
  onNavigate,
  onChoose,
  onCancel,
  onSaveWithoutLocation,
}: {
  view: LocationView | null
  item: { name: string; imageSrc?: string }
  isOpening: boolean
  onNavigate: (locationId: number | undefined) => void
  onChoose: (location: Location, marker: MarkerPosition | null) => void
  onCancel: () => void
  onSaveWithoutLocation: () => void
}) {
  return (
    <div className="mb-6">
      {view ? (
        <ItemLocationPicker
          view={view}
          item={item}
          isOpening={isOpening}
          onNavigate={onNavigate}
          onChoose={onChoose}
          onCancel={onCancel}
          footer={
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={onSaveWithoutLocation}
            >
              Ohne Ort speichern
            </Button>
          }
        />
      ) : (
        <Loader2Icon
          className="mx-auto w-6 h-6 animate-spin"
          aria-label="Orte werden geladen"
        />
      )}
    </div>
  )
}
