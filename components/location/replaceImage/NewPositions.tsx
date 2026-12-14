import { useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { percentPosition } from "@/src/lib/loupe"
import type { ReviewMarker } from "@/src/lib/markerReview"
import type { Point } from "@/src/lib/markerTransform"
import { Loupe } from "../Loupe"
import { ImagePane, percent } from "./ImagePane"

/** A press on the image in percent, to 0.1% like all markers */
function positionOn(
  element: HTMLElement,
  event: { clientX: number; clientY: number },
) {
  return percentPosition(element.getBoundingClientRect(), {
    x: event.clientX,
    y: event.clientY,
  })
}

/**
 * The new image with the placed markers: tap to place the selected one,
 * drag a marker to move it, with a loupe under the finger
 */
export function NewPositions({
  newImage,
  markers,
  selected,
  onTap,
  onSelect,
  onDrag,
}: {
  newImage: string
  markers: ReviewMarker[]
  selected: ReviewMarker | undefined
  onTap: (position: Point) => void
  onSelect: (key: string) => void
  onDrag: (key: string, position: Point) => void
}) {
  const surface = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  // Where the finger is while dragging a marker, for the loupe
  const [dragFinger, setDragFinger] = useState<Point | null>(null)

  const stopDragging = () => {
    dragging.current = false
    setDragFinger(null)
  }

  return (
    <div>
      <p className="mb-1 text-sm font-medium">Neues Bild</p>
      <div ref={surface} className="relative w-full">
        <ImagePane src={newImage} label="Neues Bild" onTap={onTap} />
        {markers.map((marker) => {
          if (!marker.position) return null
          const isSelected = marker.key === selected?.key
          return (
            <button
              key={marker.key}
              type="button"
              aria-label={marker.label}
              aria-pressed={isSelected}
              title={marker.label}
              className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 touch-none items-center justify-center"
              style={{
                left: percent(marker.position.x),
                top: percent(marker.position.y),
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                dragging.current = true
                onSelect(marker.key)
                setDragFinger({ x: e.clientX, y: e.clientY })
              }}
              onPointerMove={(e) => {
                if (dragging.current && surface.current) {
                  setDragFinger({ x: e.clientX, y: e.clientY })
                  onDrag(marker.key, positionOn(surface.current, e))
                }
              }}
              onPointerUp={stopDragging}
              onPointerCancel={stopDragging}
            >
              <span
                className={cn(
                  "block rounded-full border-2 border-white",
                  isSelected
                    ? "h-5 w-5 bg-amber-500"
                    : "h-3.5 w-3.5 bg-sky-600",
                )}
              />
            </button>
          )
        })}
        {dragFinger && selected?.position && surface.current && (
          <Loupe
            src={newImage}
            image={surface.current.getBoundingClientRect()}
            at={selected.position}
            finger={dragFinger}
          />
        )}
      </div>
    </div>
  )
}
