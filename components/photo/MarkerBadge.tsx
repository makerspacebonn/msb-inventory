import { PackageIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * How a marked thing looks on a location photo (UX-077): a sublocation as
 * its number, an item as a smaller package. Keeps its size on any photo
 */
export function MarkerBadge({
  number,
  highlighted = false,
}: {
  /** Sublocations have one, items don't */
  number?: number
  highlighted?: boolean
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid place-items-center rounded-full transition-transform",
        number === undefined ? "size-6" : "size-7 text-sm font-bold",
        // The chosen one turns yellow, the others keep their colour
        highlighted
          ? "scale-125 bg-highlight text-highlight-foreground shadow-[0_0_0_2px_white,0_2px_8px_rgb(0_0_0/0.6)]"
          : number === undefined
            ? "border border-foreground/30 bg-card text-foreground shadow-[0_0_0_2px_white,0_1px_4px_rgb(0_0_0/0.5)]"
            : "bg-brand text-brand-foreground shadow-[0_0_0_2px_white,0_1px_4px_rgb(0_0_0/0.5)]",
      )}
    >
      {number ?? <PackageIcon className="size-3.5" />}
    </span>
  )
}
