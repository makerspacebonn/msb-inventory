import * as DialogPrimitive from "@radix-ui/react-dialog"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { ChevronRightIcon, XIcon } from "lucide-react"
import { responsiveImage } from "@/src/lib/imageUrls"
import { wayToItem } from "@/src/lib/wayToItem"

/**
 * The whole way to the item, from the building to its place (UX-046): each
 * step with its photo and a ring where the next step is. It opens at the
 * step `at` (a location id), or at the start. A step opens its location
 * page; going back from there returns to the item
 */
export function WholeWay({
  item,
  at,
  onClose,
}: {
  item: Item
  /** Open at this location; null is closed */
  at: number | "start" | null
  /** Closed; focus goes back to what opened it */
  onClose: () => void
}) {
  const steps = wayToItem(item.locationChain ?? [], item)
  return (
    <DialogPrimitive.Root
      open={at !== null}
      onOpenChange={(open) => open || onClose()}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 overflow-y-auto bg-background outline-none"
          onOpenAutoFocus={(event) => {
            if (at === null || at === "start") return
            // Straight to the step that was tapped
            event.preventDefault()
            const content = event.currentTarget
            if (content instanceof HTMLElement) keepInView(content, at)
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            onClose()
          }}
        >
          <div className="mx-auto max-w-128 px-4 pb-10">
            <div className="sticky top-0 z-10 -mx-4 flex items-center gap-2 bg-background/95 py-2 pr-2 pl-4 backdrop-blur">
              <DialogPrimitive.Title className="flex-1 text-lg font-bold">
                Weg zum Item
              </DialogPrimitive.Title>
              <DialogPrimitive.Close
                aria-label="Schließen"
                className="grid size-11 place-items-center rounded-full hover:bg-muted"
              >
                <XIcon className="size-6" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
            <p className="font-semibold wrap-anywhere">{item.name}</p>
            <DialogPrimitive.Description className="mb-4 text-sm text-muted-foreground">
              Von außen nach innen. Der grüne Ring zeigt jeweils, wo es
              weitergeht.
            </DialogPrimitive.Description>
            <ol className="grid gap-5">
              {steps.map(({ location, marker, next }, i) => (
                <li
                  key={location.id}
                  data-step={location.id}
                  className="grid scroll-mt-16 gap-2"
                >
                  <Link
                    to="/locations"
                    search={{ id: location.id }}
                    // Closed at once, not only when the location page is there
                    onClick={onClose}
                    className="flex min-h-11 items-center gap-3 hover:underline"
                  >
                    <span
                      className="grid size-8 shrink-0 place-items-center rounded-full bg-brand font-bold text-brand-foreground"
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 text-lg font-bold wrap-anywhere">
                      {location.name}
                    </span>
                    <ChevronRightIcon
                      className="size-5 shrink-0"
                      aria-hidden="true"
                    />
                  </Link>
                  {location.imagePath && (
                    <figure>
                      {/* Sized by the photo, so the ring sits where it was set */}
                      <div className="relative overflow-hidden rounded-xl border bg-muted">
                        <img
                          className="block w-full"
                          loading={i < 2 ? "eager" : "lazy"}
                          {...responsiveImage(
                            "locations",
                            location.imagePath,
                            "(min-width: 544px) 512px, 100vw",
                          )}
                          alt={`Foto von ${location.name}`}
                        />
                        {marker && (
                          <span
                            aria-hidden="true"
                            className="absolute size-9 -translate-1/2 rounded-full border-[3px] border-brand shadow-[0_0_0_2px_white]"
                            style={{
                              left: `${marker.x}%`,
                              top: `${marker.y}%`,
                            }}
                          />
                        )}
                      </div>
                      {marker && (
                        <figcaption className="mt-1 text-sm text-muted-foreground wrap-anywhere">
                          Markiert: {next}
                        </figcaption>
                      )}
                    </figure>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/**
 * Shows the step `id` at the top and focuses its link. Photos above it load
 * afterwards and would push it down, so it stays at the top while they do,
 * until the user scrolls or touches the view
 */
function keepInView(content: HTMLElement, id: number) {
  const step = content.querySelector<HTMLElement>(`[data-step="${id}"]`)
  if (!step) return
  step.querySelector("a")?.focus({ preventScroll: true })
  const show = () => step.scrollIntoView({ block: "start" })
  show()
  const observer = new ResizeObserver(show)
  const list = step.parentElement
  if (list) observer.observe(list)
  const stop = () => {
    observer.disconnect()
    for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) {
      content.removeEventListener(type, stop)
    }
  }
  for (const type of ["wheel", "touchstart", "keydown", "pointerdown"]) {
    content.addEventListener(type, stop, { passive: true })
  }
  setTimeout(stop, 5000)
}
