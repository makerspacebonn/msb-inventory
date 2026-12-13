import type { Item } from "@server/app/types"
import { ImageIcon } from "lucide-react"
import { imageUrl } from "@/src/lib/imageUrls"

/** An item's photo as a 64 px square in a list row, or a placeholder */
export function ItemThumb({ item }: { item: Pick<Item, "imagePath"> }) {
  if (!item.imagePath) {
    return (
      <span
        className="grid size-16 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
        aria-hidden="true"
      >
        <ImageIcon className="size-6" />
      </span>
    )
  }
  return (
    <img
      src={imageUrl("items", item.imagePath, "s")}
      alt=""
      loading="lazy"
      className="size-16 shrink-0 rounded-lg object-cover"
    />
  )
}
