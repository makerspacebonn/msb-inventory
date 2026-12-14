import { Button } from "@components/ui/button"
import { XIcon } from "lucide-react"
import type { ReviewMarker } from "@/src/lib/markerReview"
import {
  type MarkerState,
  markerState,
  openMarkersNotice,
} from "@/src/lib/replaceImageFlow"

const STATE_TEXT: Record<MarkerState, string | null> = {
  placed: null,
  open: "noch ohne Platz",
  removed: "wird entfernt",
}

/** The warning about markers that don't fit on the new image */
export function OpenMarkersAlert({ open }: { open: ReviewMarker[] }) {
  const notice = openMarkersNotice(open)
  if (!notice) return null
  return (
    <div
      role="alert"
      className="rounded-lg border border-amber-500/50 p-3 text-sm"
    >
      <p className="font-medium">{notice.title}</p>
      <p className="text-muted-foreground">{notice.hint}</p>
    </div>
  )
}

/** Every marker, to select it or remove it from the location */
export function MarkerList({
  markers,
  selectedKey,
  onSelect,
  onRemove,
}: {
  markers: ReviewMarker[]
  selectedKey: string | undefined
  onSelect: (key: string) => void
  onRemove: (key: string) => void
}) {
  return (
    <ul aria-label="Marker" className="divide-y rounded-lg border">
      {markers.map((marker) => {
        const state = markerState(marker)
        const stateText = STATE_TEXT[state]
        return (
          <li key={marker.key} className="flex items-center gap-2 p-1">
            <Button
              variant={marker.key === selectedKey ? "secondary" : "ghost"}
              className="min-w-0 flex-1 justify-start"
              aria-pressed={marker.key === selectedKey}
              onClick={() => onSelect(marker.key)}
            >
              <span className="truncate">{marker.label}</span>
              {stateText && (
                <span className="text-sm text-muted-foreground">
                  {stateText}
                </span>
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0"
              aria-label={`Marker von ${marker.label} entfernen`}
              disabled={state === "removed"}
              onClick={() => onRemove(marker.key)}
            >
              <XIcon className="h-4 w-4" />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
