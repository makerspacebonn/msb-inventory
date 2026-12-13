import { BorrowerLine } from "@components/item/ItemLent"
import { CancelLendingButton } from "@components/lending/CancelLendingButton"
import { CalendarClockIcon } from "lucide-react"
import { type ItemLending, periodText } from "@/src/lib/lending"

/**
 * The lendings of the item announced for later (LEND-004), so everyone sees
 * when it won't be here. Who has it is told only to that person and to
 * lending admins, who can call any of them off
 */
export function ItemAnnounced({ lendings }: { lendings: ItemLending[] }) {
  if (lendings.length === 0) return null
  return (
    <section aria-label="Angekündigt" className="rounded-xl border bg-card p-3">
      <h2 className="flex items-center gap-2 font-semibold">
        <CalendarClockIcon className="size-5" />
        Angekündigt
      </h2>
      <ul className="mt-2 grid gap-2">
        {lendings.map((lending) => (
          <li key={lending.id} className="flex items-center gap-2">
            <p className="min-w-0 flex-1 text-sm">
              {periodText(lending.startedAt, lending.dueAt)}
              {lending.mine && " (du)"}
              {lending.borrower && !lending.mine && (
                <BorrowerLine borrower={lending.borrower} />
              )}
            </p>
            {(lending.mine || lending.borrower) && (
              <CancelLendingButton
                lendingId={lending.id}
                className="h-11 shrink-0"
              >
                Absagen
              </CancelLendingButton>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
