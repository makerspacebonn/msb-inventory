import { Thumb } from "@components/Thumb"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import type { HomeItem } from "@/src/repositories/HomeRepository"

/** An item as a row: photo, name and a line below, linking to its page */
export function ItemLine({
  item,
  children,
}: {
  item: HomeItem
  children?: ReactNode
}) {
  return (
    <Link
      to="/i/$itemId"
      params={{ itemId: item.id.toString() }}
      className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 hover:underline"
    >
      <Thumb folder="items" imagePath={item.imagePath} size="sm" />
      <span className="grid min-w-0">
        <span className="font-semibold wrap-anywhere">{item.name}</span>
        {children}
      </span>
    </Link>
  )
}
