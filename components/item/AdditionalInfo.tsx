import { Link } from "@tanstack/react-router"
import type { Item } from "@/src/app/types"
import { categorySearchTerm } from "@/src/lib/searchQuery"

/** Whether the item has anything for its "Details" */
export const hasAdditionalInfo = (item: Item): boolean =>
  Boolean(item.manufacturer || item.model || item.category || item.morestuff)

/** Manufacturer, model, category and further notes of an item */
export function AdditionalInfo({ item }: { item: Item }) {
  return (
    hasAdditionalInfo(item) && (
      <div className="space-y-2">
        {item.manufacturer && (
          <div className="flex gap-2 text-sm">
            <span className="text-muted-foreground font-medium">
              Hersteller:
            </span>
            <span>{item.manufacturer}</span>
          </div>
        )}
        {item.model && (
          <div className="flex gap-2 text-sm">
            <span className="text-muted-foreground font-medium">Modell:</span>
            <span>{item.model}</span>
          </div>
        )}
        {item.category && (
          <div className="flex gap-2 text-sm">
            <span className="text-muted-foreground font-medium">
              Kategorie:
            </span>
            <Link
              to="/items"
              search={{ q: categorySearchTerm(item.category) }}
              title="Alle Items dieser Kategorie anzeigen"
              className="touch-area text-brand-text hover:underline"
            >
              {item.category}
            </Link>
          </div>
        )}
        {item.morestuff && (
          <div className="text-sm">
            <span className="text-muted-foreground font-medium block mb-1">
              Weitere Infos:
            </span>
            <p className="whitespace-pre-wrap">{item.morestuff}</p>
          </div>
        )}
      </div>
    )
  )
}
