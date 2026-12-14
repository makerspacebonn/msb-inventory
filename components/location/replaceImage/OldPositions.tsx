import type { ReviewMarker } from "@/src/lib/markerReview"
import { ImagePane, Overlay } from "./ImagePane"

/** The old image with each marker's old position, as a reference */
export function OldPositions({
  oldImage,
  markers,
  selected,
}: {
  oldImage: string
  markers: ReviewMarker[]
  selected: ReviewMarker | undefined
}) {
  const isSelected = (marker: ReviewMarker) => marker.key === selected?.key

  return (
    // Stays on screen on phones too
    <div className="sticky top-16 z-10 flex items-start gap-3 bg-background py-1 sm:static sm:block sm:py-0">
      <div className="w-32 shrink-0 sm:w-full">
        <p className="mb-1 hidden text-sm font-medium sm:block">Altes Bild</p>
        <ImagePane src={oldImage} label="Altes Bild">
          {markers.map((marker) => (
            <Overlay
              key={marker.key}
              at={marker.old}
              testId={isSelected(marker) ? "old-position" : undefined}
              className={
                isSelected(marker)
                  ? "z-10 h-5 w-5 border-2 border-white bg-amber-500"
                  : "h-2.5 w-2.5 border border-gray-900/60 bg-white/60"
              }
            />
          ))}
        </ImagePane>
      </div>
      {selected && (
        <p
          role="status"
          className="line-clamp-6 text-sm text-muted-foreground sm:mt-1"
        >
          Alte Position von {selected.label}
        </p>
      )}
    </div>
  )
}
