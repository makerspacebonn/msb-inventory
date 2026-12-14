import { Thumb } from "@components/Thumb"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { PackageIcon } from "lucide-react"

/** The items at the shown location, as tiles, or a note that there are none */
export function LocationItems({ items }: { items: Item[] }) {
  return (
    <>
      <h3 className="text-lg font-semibold mb-3">
        Items an diesem Ort ({items.length})
      </h3>
      {items.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          {items.map((item) => (
            <ItemTile key={item.id} item={item} />
          ))}
        </div>
      ) : (
        <div className="text-center py-8 text-muted-foreground">
          <PackageIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
          <p>Keine Items an diesem Ort</p>
        </div>
      )}
    </>
  )
}

function ItemTile({ item }: { item: Item }) {
  return (
    <Link
      to="/i/$itemId"
      params={{ itemId: item.id.toString() }}
      className="border rounded-lg p-3 flex flex-col items-center gap-2 hover:bg-muted transition-colors"
    >
      <Thumb folder="items" imagePath={item.imagePath} size="tile" />
      <span className="text-sm font-medium text-center">{item.name}</span>
    </Link>
  )
}
