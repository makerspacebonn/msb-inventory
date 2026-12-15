import { MapPinIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Where an item is, as a path on one line, cut from the left when it is
 * too long: the innermost place matters most (UX-071)
 */
export function PlacePath({
  place,
  className,
  pinClassName,
}: {
  /** "Werkstatt › Regal 3 › Box 67", see `placeText` */
  place: string
  className?: string
  pinClassName?: string
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-1", className)}>
      <MapPinIcon
        className={cn("size-3 shrink-0", pinClassName)}
        aria-hidden="true"
      />
      <span className="min-w-0 truncate text-left [direction:rtl]">
        <span dir="ltr" className="[unicode-bidi:isolate]">
          {place}
        </span>
      </span>
    </span>
  )
}
