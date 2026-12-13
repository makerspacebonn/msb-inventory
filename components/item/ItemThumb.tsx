import { Thumb } from "@components/Thumb"
import type { Item } from "@server/app/types"

/** An item's photo as a 64 px square in a list row, or a placeholder */
export function ItemThumb({ item }: { item: Pick<Item, "imagePath"> }) {
  return <Thumb folder="items" imagePath={item.imagePath} size="md" />
}
