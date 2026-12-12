import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { ImageOffIcon, MapPinIcon } from "lucide-react"
import { imageUrl } from "@/src/lib/imageUrls"
import { WarningNote } from "./WarningNote"

/** An item of a group: photo, name and where it is (UX-039) */
export function GroupMemberRow({
  item,
  stray,
  samePlace = false,
}: {
  item: Item
  /** Stored somewhere else than most of its set */
  stray: boolean
  /** Stored where the item of the page is (UX-044) */
  samePlace?: boolean
}) {
  return (
    <Link
      to="/i/$itemId"
      params={{ itemId: item.id.toString() }}
      className="flex min-h-11 min-w-0 items-center gap-3 rounded-md p-1.5 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="size-12 shrink-0 overflow-hidden rounded-md border bg-muted">
        {item.imagePath ? (
          <img
            className="size-full object-cover"
            src={imageUrl("items", item.imagePath, "s")}
            alt=""
            loading="lazy"
          />
        ) : (
          <div
            className="flex size-full items-center justify-center text-muted-foreground"
            aria-hidden="true"
          >
            <ImageOffIcon className="size-5" />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <p className="font-medium wrap-anywhere">{item.name}</p>
        <p
          className={`flex items-center gap-1 truncate text-sm ${samePlace ? "text-brand-text" : "text-muted-foreground"}`}
        >
          <MapPinIcon className="size-3 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {samePlace ? "Am selben Ort: " : ""}
            {item.locationName ?? "Ohne Ort"}
          </span>
        </p>
        {stray && <WarningNote>Liegt woanders als der Rest</WarningNote>}
      </div>
    </Link>
  )
}
