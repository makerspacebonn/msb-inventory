import { ItemThumb } from "@components/item/ItemThumb"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"

/**
 * An item in a list row: its photo and name, linking to its page, with a
 * line below that says what matters in that list
 */
export function ItemRowLink({
  item,
  className = "",
  children,
}: {
  item: Pick<Item, "id" | "name" | "imagePath">
  className?: string
  children?: ReactNode
}) {
  return (
    <Link
      to="/i/$itemId"
      params={{ itemId: item.id.toString() }}
      className={`flex min-w-0 flex-1 items-center gap-3 hover:underline ${className}`}
    >
      <ItemThumb item={item} />
      <span className="grid min-w-0">
        <span className="font-semibold wrap-anywhere">{item.name}</span>
        {children}
      </span>
    </Link>
  )
}
