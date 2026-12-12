import { useState } from "react"
import { cn } from "@/lib/utils"
import type { Item } from "@/src/app/types"
import { imageUrl, responsiveImage } from "@/src/lib/imageUrls"
import { picturePaths } from "@/src/lib/itemPictures"

/** Width of the main picture: 32rem, less the page padding on phones */
const MAIN_PICTURE_SIZES = "(min-width: 544px) 512px, calc(100vw - 2rem)"

/** The item's main picture; thumbnails below switch to its other pictures */
export function ItemPictures({ item }: { item: Item }) {
  const paths = picturePaths(item)
  const [shown, setShown] = useState(0)
  if (paths.length === 0) return null

  const current = Math.min(shown, paths.length - 1)
  return (
    <div className="mb-4">
      {/* The page's most important image: fetched first, and its space is
          kept free so nothing jumps when it arrives */}
      <img
        className="rounded-2xl w-128 aspect-square object-cover"
        {...responsiveImage("items", paths[current], MAIN_PICTURE_SIZES)}
        width={512}
        height={512}
        fetchPriority={current === 0 ? "high" : "auto"}
        alt={current === 0 ? item.name : `${item.name}, Bild ${current + 1}`}
      />
      {paths.length > 1 && (
        <ol aria-label="Bilder" className="mt-2 flex flex-wrap gap-2">
          {paths.map((path, i) => (
            <li key={path}>
              <button
                type="button"
                aria-label={`Bild ${i + 1} anzeigen`}
                aria-pressed={i === current}
                onClick={() => setShown(i)}
                className={cn(
                  "block size-16 overflow-hidden rounded-lg border-2",
                  i === current ? "border-primary" : "border-transparent",
                )}
              >
                <img
                  src={imageUrl("items", path, "s")}
                  alt=""
                  className="size-full object-cover"
                />
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
