import { ItemRowLink } from "@components/item/ItemRowLink"
import { ReturnItemButton } from "@components/item/ReturnItemButton"
import { CancelLendingButton } from "@components/lending/CancelLendingButton"
import { DueText } from "@components/lending/DueText"
import { isAnnounced } from "@/src/lib/lending"
import type { MyLending } from "@/src/repositories/LendingRepository"

/**
 * One of the user's lendings: the item, when it's due, and a button to
 * give it back, or to call it off while only announced
 */
export function MyLendingRow({ lending }: { lending: MyLending }) {
  const { item } = lending
  const now = new Date()
  return (
    <div className="flex items-center gap-1 rounded-xl border bg-card pr-2">
      <ItemRowLink item={item} className="p-2">
        <DueText lending={lending} now={now} className="text-sm" />
      </ItemRowLink>
      {isAnnounced(lending, now) ? (
        <CancelLendingButton
          lendingId={lending.id}
          className="h-11 min-w-11 shrink-0"
          label={`${item.name} absagen`}
        >
          <span className="max-sm:sr-only">Absagen</span>
        </CancelLendingButton>
      ) : (
        <ReturnItemButton
          itemId={item.id}
          className="h-11 min-w-11 shrink-0"
          label={`${item.name} zurückgeben`}
        >
          <span className="max-sm:sr-only">Zurückgeben</span>
        </ReturnItemButton>
      )}
    </div>
  )
}
