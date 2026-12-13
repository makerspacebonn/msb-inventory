import type { Item } from "@server/app/types"
import { HouseIcon } from "lucide-react"

/** That an item must stay in the space and can't be borrowed (LEND-002) */
export function ItemStaysHere({ item }: { item: Pick<Item, "lendable"> }) {
  if (item.lendable) return null
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <HouseIcon className="size-4 shrink-0" aria-hidden="true" />
      Bleibt im Space, kann nicht ausgeliehen werden.
    </p>
  )
}
