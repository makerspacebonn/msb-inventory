import { PhotoViewer } from "@components/photo/PhotoViewer"
import { CircleIcon } from "lucide-react"
import { useState } from "react"
import { cropAround, type Percent } from "@/src/lib/cropAround"
import { responsiveImage } from "@/src/lib/imageUrls"

const FRAME = 4 / 3

/** The cropped location photo, opening full screen with its marker (UX-045) */
export function LocationPhoto({
  imagePath,
  name,
  marker,
  faded,
}: {
  imagePath: string
  name: string
  marker?: Percent
  /** For a missing item: it was here, it isn't now */
  faded: boolean
}) {
  return (
    <PhotoViewer
      title={name}
      photos={[
        {
          folder: "locations",
          path: imagePath,
          alt: `Foto von ${name}`,
          marker,
        },
      ]}
    >
      <button
        type="button"
        aria-label={`Foto von ${name} im Vollbild`}
        className={`block w-full cursor-zoom-in ${faded ? "opacity-60" : ""} focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-ring`}
      >
        <CroppedPhoto imagePath={imagePath} name={name} marker={marker} />
      </button>
    </PhotoViewer>
  )
}

/**
 * The location photo fills a 4:3 frame, cropped so the marker is as close to
 * the middle as possible
 */
function CroppedPhoto({
  imagePath,
  name,
  marker,
}: {
  imagePath: string
  name: string
  marker?: Percent
}) {
  // Known once loaded; until then the photo is centred and the marker waits
  const [aspect, setAspect] = useState<number | null>(null)
  const measure = (img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth > 0) {
      setAspect(img.naturalWidth / img.naturalHeight)
    }
  }
  const crop = aspect === null ? null : cropAround(aspect, FRAME, marker)
  return (
    <div className="relative aspect-4/3 w-full overflow-hidden">
      <img
        ref={measure}
        onLoad={(event) => measure(event.currentTarget)}
        className={crop ? "absolute max-w-none" : "size-full object-cover"}
        style={
          crop
            ? {
                left: `${crop.photo.left}%`,
                top: `${crop.photo.top}%`,
                width: `${crop.photo.width}%`,
                height: `${crop.photo.height}%`,
              }
            : undefined
        }
        {...responsiveImage(
          "locations",
          imagePath,
          "(min-width: 544px) 512px, 100vw",
        )}
        alt={`Foto von ${name}`}
      />
      {crop && marker && (
        <CircleIcon
          className="absolute size-8 text-brand drop-shadow-[0_0_2px_white]"
          strokeWidth={3}
          aria-hidden="true"
          style={{
            top: `calc(${crop.marker.y}% - 1rem)`,
            left: `calc(${crop.marker.x}% - 1rem)`,
          }}
        />
      )}
    </div>
  )
}
