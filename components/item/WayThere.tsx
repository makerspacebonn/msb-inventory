import type { Item, Location } from "@server/app/types"
import { ChevronRightIcon, MapPinIcon } from "lucide-react"
import { type MouseEvent, useRef, useState } from "react"
import { imageUrl } from "@/src/lib/imageUrls"
import { WholeWay } from "./WholeWay"

/**
 * The outer locations, outermost first; each opens the whole way at that
 * step (UX-046)
 */
export function WayThere({ way, item }: { way: Location[]; item: Item }) {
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
        {way.map((location) => (
          <li key={location.id} className="w-[calc((100%-1.5rem)/4)] shrink-0">
            <button
              type="button"
              onClick={open(location.id)}
              aria-label={`${location.name} auf dem Weg zeigen`}
              className="block w-full rounded-lg text-center text-sm hover:underline"
            >
              {location.imagePath ? (
                <img
                  src={imageUrl("locations", location.imagePath, "s")}
                  alt=""
                  loading="lazy"
                  className="mb-1 aspect-square w-full rounded-lg bg-black object-cover"
                />
              ) : (
                <span
                  className="mb-1 flex aspect-square w-full items-center justify-center rounded-lg bg-muted text-muted-foreground"
                  aria-hidden="true"
                >
                  <MapPinIcon className="size-6" />
                </span>
              )}
              <span className="line-clamp-2 block hyphens-auto wrap-break-word">
                {location.name}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <WholeWay
        item={item}
        at={at}
        onClose={() => {
          setAt(null)
          opener.current?.focus()
        }}
      />
    </div>
  )
}
