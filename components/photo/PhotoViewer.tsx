import * as DialogPrimitive from "@radix-ui/react-dialog"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  MinusIcon,
  PlusIcon,
  XIcon,
} from "lucide-react"
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react"
import { cn } from "@/lib/utils"
import { type ImageFolderName, imageUrl } from "@/src/lib/imageUrls"
import {
  DOUBLE_TAP_SCALE,
  FITTED,
  fitInto,
  isZoomed,
  MAX_SCALE,
  onScreen,
  type Point,
  panBy,
  type Size,
  STEP,
  type View,
  zoomAt,
  zoomTo,
} from "@/src/lib/zoomView"
import { useZoomGestures } from "./useZoomGestures"

export type ViewerPhoto = {
  folder: ImageFolderName
  path: string
  alt: string
  /** Where the item is in the photo, in percent; zooming leads there */
  marker?: Point
}

/** One step of the mouse wheel */
const WHEEL_STEP = 1.15
/** The buttons zoom around the middle of the stage */
const MIDDLE: Point = { x: 0, y: 0 }

/**
 * Photos full screen (UX-045): zoom with two fingers, a double tap, the
 * buttons or the mouse wheel; swipe or the arrows for the next photo. The
 * marker keeps its size, so it stays easy to see on a zoomed photo
 */
export function PhotoViewer({
  title,
  photos,
  children,
}: {
  title: string
  photos: ViewerPhoto[]
  /** The button that opens it; it gets the focus back on closing */
  children: ReactNode
}) {
  const [index, setIndex] = useState(0)
  const photo = photos[Math.min(index, photos.length - 1)]
  const many = photos.length > 1
  const go = (step: number) =>
    setIndex((at) => (at + step + photos.length) % photos.length)

  return (
    // Each opening starts with the first photo
    <DialogPrimitive.Root onOpenChange={(open) => open && setIndex(0)}>
      <DialogPrimitive.Trigger asChild>{children}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col bg-[#0c1511] text-white outline-none"
          onKeyDown={(event) => {
            if (!many) return
            if (event.key === "ArrowRight") go(1)
            if (event.key === "ArrowLeft") go(-1)
          }}
        >
          <div className="flex h-14 shrink-0 items-center pr-2 pl-4">
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate font-semibold">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              {many
                ? `Foto ${index + 1} von ${photos.length}`
                : "Foto im Vollbild"}
            </DialogPrimitive.Description>
            <DialogPrimitive.Close
              aria-label="Schließen"
              className="grid size-11 place-items-center rounded-full hover:bg-white/15"
            >
              <XIcon className="size-6" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>
          {photo && (
            // A new photo starts fitted again
            <ZoomStage
              key={photo.path}
              photo={photo}
              onSwipe={many ? go : undefined}
            />
          )}
          {many && (
            <div className="flex shrink-0 justify-center">
              {photos.map((each, i) => (
                <button
                  key={each.path}
                  type="button"
                  aria-label={`Foto ${i + 1} zeigen`}
                  aria-current={i === index}
                  onClick={() => setIndex(i)}
                  className="grid size-11 place-items-center"
                >
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      i === index ? "bg-white" : "bg-white/35",
                    )}
                  />
                </button>
              ))}
            </div>
          )}
          {photo && (
            <p className="shrink-0 pb-[max(1rem,env(safe-area-inset-bottom))] text-center text-sm text-white/70">
              {many
                ? "Wischen für weitere Fotos, zwei Finger zum Zoomen"
                : "Zwei Finger oder doppelt tippen zum Zoomen"}
            </p>
          )}
          {many && (
            <>
              <ArrowButton side="left" onClick={() => go(-1)} />
              <ArrowButton side="right" onClick={() => go(1)} />
            </>
          )}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function ArrowButton({
  side,
  onClick,
}: {
  side: "left" | "right"
  onClick: () => void
}) {
  const Icon = side === "left" ? ChevronLeftIcon : ChevronRightIcon
  return (
    <button
      type="button"
      aria-label={side === "left" ? "Vorheriges Foto" : "Nächstes Foto"}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 grid size-12 -translate-y-1/2 place-items-center rounded-full bg-black/40 hover:bg-black/60",
        side === "left" ? "left-2" : "right-2",
      )}
    >
      <Icon className="size-6" aria-hidden="true" />
    </button>
  )
}

/** One photo with its zoom: gestures on the stage, buttons below it */
function ZoomStage({
  photo,
  onSwipe,
}: {
  photo: ViewerPhoto
  /** Goes to the next (1) or previous (-1) photo */
  onSwipe?: (step: number) => void
}) {
  const stageRef = useRef<HTMLDivElement>(null)
  const stage = useSize(stageRef)
  const [aspect, setAspect] = useState<number | null>(null)
  const [view, setView] = useState<View>(FITTED)
  const fitted = aspect === null ? stage : fitInto(aspect, stage)
  const zoomed = isZoomed(view)

  /** Zooms by `factor`, keeping `at` in place */
  const zoomBy = (factor: number, at: Point) =>
    setView((current) =>
      zoomAt(current, current.scale * factor, at, fitted, stage),
    )
  /** Zooms in to `scale`, towards the marker if there is one, else `at` */
  const zoomIn = (scale: number, at: Point) =>
    setView((current) =>
      photo.marker && !isZoomed(current)
        ? zoomTo(photo.marker, scale, fitted, stage)
        : zoomAt(current, scale, at, fitted, stage),
    )

  const { fromMiddle, handlers } = useZoomGestures(stageRef, {
    pinch: zoomBy,
    pan: (by) =>
      zoomed && setView((current) => panBy(current, by, fitted, stage)),
    // A zoomed photo moves instead
    swipe: zoomed ? undefined : onSwipe,
    doubleTap: (at) =>
      zoomed ? setView(FITTED) : zoomIn(DOUBLE_TAP_SCALE, at),
  })

  const marker =
    photo.marker && aspect !== null
      ? onScreen(photo.marker, view, fitted)
      : null

  return (
    <>
      <div
        ref={stageRef}
        role="presentation"
        className="relative min-h-0 flex-1 touch-none overflow-hidden select-none"
        {...handlers}
        onWheel={(event) =>
          zoomBy(
            event.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP,
            fromMiddle(event.clientX, event.clientY),
          )
        }
      >
        <img
          src={imageUrl(photo.folder, photo.path)}
          alt={photo.alt}
          draggable={false}
          onLoad={(event) =>
            setAspect(
              event.currentTarget.naturalWidth /
                event.currentTarget.naturalHeight,
            )
          }
          className="absolute top-1/2 left-1/2 max-w-none"
          style={{
            width: fitted.width,
            height: fitted.height,
            transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        />
        {marker && (
          <span
            data-testid="marker"
            aria-hidden="true"
            className="pointer-events-none absolute size-9 -translate-1/2 rounded-full border-[3px] border-brand shadow-[0_0_0_2px_white]"
            style={{
              left: `calc(50% + ${marker.x}px)`,
              top: `calc(50% + ${marker.y}px)`,
            }}
          />
        )}
      </div>
      <div className="flex shrink-0 items-center justify-center gap-3 pt-3 pb-2">
        <ZoomButton
          label="Verkleinern"
          disabled={!zoomed}
          onClick={() => zoomBy(1 / STEP, MIDDLE)}
        >
          <MinusIcon className="size-6" aria-hidden="true" />
        </ZoomButton>
        <output aria-label="Zoom" className="min-w-14 text-center">
          {Math.round(view.scale * 100)} %
        </output>
        <ZoomButton
          label="Vergrößern"
          disabled={view.scale >= MAX_SCALE}
          onClick={() => zoomIn(view.scale * STEP, MIDDLE)}
        >
          <PlusIcon className="size-6" aria-hidden="true" />
        </ZoomButton>
      </div>
    </>
  )
}

/** An element's size, kept up to date */
function useSize(ref: RefObject<HTMLElement | null>): Size {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}

function ZoomButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-12 place-items-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-40"
    >
      {children}
    </button>
  )
}
