import type { ReactNode } from "react"
import { cn } from "@/lib/utils"
import type { Point } from "@/src/lib/markerTransform"
import { PlacementSurface } from "../PlacementSurface"

export const percent = (value: number) => `${value}%`

/** Something round centred on a spot of an image */
export function Overlay({
  at,
  className,
  testId,
  children,
}: {
  at: Point
  className?: string
  testId?: string
  children?: ReactNode
}) {
  return (
    <div
      data-testid={testId}
      className={cn(
        "pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full",
        className,
      )}
      style={{ left: percent(at.x), top: percent(at.y) }}
    >
      {children}
    </div>
  )
}

/** An image with things on top; tappable while `onTap` is set */
export function ImagePane({
  src,
  label,
  onTap,
  children,
}: {
  src: string
  label: string
  onTap?: (position: Point) => void
  children?: ReactNode
}) {
  if (onTap) {
    return (
      <PlacementSurface src={src} label={label} onPlace={onTap}>
        {children}
      </PlacementSurface>
    )
  }
  return (
    <div className="relative w-full">
      <img src={src} alt={label} className="block w-full rounded-lg" />
      {children}
    </div>
  )
}
