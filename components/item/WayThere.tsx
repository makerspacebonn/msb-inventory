import { Thumb } from "@components/Thumb"
import type { Location, ParentLocationMarker } from "@server/app/types"
import { ChevronRightIcon } from "lucide-react"
import { type MouseEvent, useRef, useState } from "react"
import { wayToItem } from "@/src/lib/wayToItem"
import { WholeWay } from "./WholeWay"

/**
 * The outer locations, outermost first; each opens the whole way at that
 * step (UX-046). Used for items and locations alike (ARCH-017)
 */
export function WayThere({
  way,
  target,
  title,
  innermostShownAbove = false,
}: {
  /** The locations around the target, outermost first */
  way: Location[]
  /** The page already shows the innermost one large: not again in the strip */
  innermostShownAbove?: boolean
  /** Where the way leads, and where it is in the innermost photo */
  target: { name: string; parentLocationMarker?: ParentLocationMarker | null }
  /** The whole way's heading, e.g. "Weg zum Item" */
  title: string
}) {
  const [at, setAt] = useState<number | "start" | null>(null)
  // Focus returns to the button that opened the whole way
  const opener = useRef<HTMLButtonElement | null>(null)
  const open =
    (step: number | "start") => (event: MouseEvent<HTMLButtonElement>) => {
      opener.current = event.currentTarget
      setAt(step)
    }
  return (
    <div className="px-3 pb-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Weg dorthin</p>
        <button
          type="button"
          onClick={open("start")}
          className="flex min-h-11 items-center gap-0.5 text-sm font-semibold text-brand-text hover:underline"
        >
          Ganzen Weg zeigen
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </button>
      </div>
      <ol className="flex gap-2 overflow-x-auto">
        {(innermostShownAbove ? way.slice(0, -1) : way).map((location) => (
          <li key={location.id} className="w-[calc((100%-1.5rem)/4)] shrink-0">
            <button
              type="button"
              onClick={open(location.id)}
              aria-label={`${location.name} auf dem Weg zeigen`}
              className="block w-full rounded-lg text-center text-sm hover:underline"
            >
              <Thumb
                folder="locations"
                imagePath={location.imagePath}
                size="tile"
                sizes="96px"
                className="mb-1 bg-black"
              />
              <span className="line-clamp-2 block hyphens-auto wrap-break-word">
                {location.name}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <WholeWay
        title={title}
        target={target.name}
        steps={wayToItem([...way].reverse(), target)}
        at={at}
        onClose={() => {
          setAt(null)
          opener.current?.focus()
        }}
      />
    </div>
  )
}
