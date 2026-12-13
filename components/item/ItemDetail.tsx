import { ItemGroups } from "@components/group/ItemGroups"
import {
  AdditionalInfo,
  hasAdditionalInfo,
} from "@components/item/AdditionalInfo"
import { ItemAnnounced } from "@components/item/ItemAnnounced"
import { ItemHeader } from "@components/item/ItemHeader"
import { ItemLent } from "@components/item/ItemLent"
import { ItemLinks } from "@components/item/ItemLinks"
import { ItemMissing } from "@components/item/ItemMissing"
import { ItemStaysHere } from "@components/item/ItemStaysHere"
import { ItemUsedUp } from "@components/item/ItemUsedUp"
import { ItemWhere } from "@components/item/ItemWhere"
import { Tags } from "@components/item/Tags"
import type { Item, ItemGroupWithMembers } from "@server/app/types"
import { ChevronDownIcon } from "lucide-react"
import { propertyText } from "@/src/lib/itemProperties"
import type { ItemLendings } from "@/src/lib/lending"

/**
 * An item's page (UX-044): what it is, then where it is, then what belongs
 * with it; the rest further down, details folded away
 */
export function ItemDetail({
  item,
  groups,
  lendings,
  canEdit,
}: {
  item: Item
  groups: ItemGroupWithMembers[]
  lendings: ItemLendings
  /** Shows what logged-in users can change */
  canEdit: boolean
}) {
  return (
    <div className="grid gap-4">
      <ItemHeader item={item} />
      <ItemMissing item={item} />
      <ItemUsedUp item={item} canEdit={canEdit} />
      <ItemLent itemId={item.id} lending={lendings.current} />
      <ItemAnnounced lendings={lendings.announced} />
      <ItemWhere item={item} canEdit={canEdit} />
      <ItemGroups item={item} groups={groups} />
      <ItemStaysHere item={item} />
      {item.description && (
        <p className="whitespace-pre-wrap">{item.description}</p>
      )}
      <ItemLinks links={item.links ?? []} />
      <ItemDetails item={item} />
      <Tags tags={item.tags} />
    </div>
  )
}

function ItemDetails({ item }: { item: Item }) {
  if (!hasAdditionalInfo(item)) return null
  // Manufacturer and model are under the name already; this says what else
  return (
    <details className="group min-w-0 rounded-xl border bg-card">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">Details</span>
          {item.properties.length > 0 ? (
            // What it is like, readable without opening (UX-057)
            <span className="block truncate text-sm text-muted-foreground">
              {item.properties.map(propertyText).join(" · ")}
            </span>
          ) : (
            item.morestuff && (
              <span className="block truncate text-sm text-muted-foreground">
                Mit weiteren Infos
              </span>
            )
          )}
        </span>
        <ChevronDownIcon
          className="size-5 shrink-0 transition-transform group-open:rotate-180"
          aria-hidden="true"
        />
      </summary>
      <div className="border-t px-4 py-3">
        <AdditionalInfo item={item} />
      </div>
    </details>
  )
}
