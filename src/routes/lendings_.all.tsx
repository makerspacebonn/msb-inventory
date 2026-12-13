import { BorrowerLine } from "@components/item/ItemLent"
import { ItemThumb } from "@components/item/ItemThumb"
import { CancelLendingButton } from "@components/lending/CancelLendingButton"
import { ChangeDueDialog } from "@components/lending/ChangeDueDialog"
import { CollectedToLend } from "@components/lending/CollectedToLend"
import { DueText } from "@components/lending/DueText"
import { LendingList } from "@components/lending/LendingList"
import { createFileRoute, Link } from "@tanstack/react-router"
import { fetchAllLendings } from "@/src/actions/lendingActions"
import { requireLendingAdmin } from "@/src/lib/access"
import {
  borrowerName,
  byUrgency,
  isAnnounced,
  isOverdue,
  lendingLine,
} from "@/src/lib/lending"
import type { AnyLending } from "@/src/repositories/LendingRepository"

// Everything lent out or announced, for those who keep track of it
// (LEND-003, LEND-004)
export const Route = createFileRoute("/lendings_/all")({
  component: AllLendingsPage,
  beforeLoad: ({ context }) => requireLendingAdmin(context),
  loader: async () => byUrgency(await fetchAllLendings(), new Date()),
  head: () => ({ meta: [{ title: "Alle Ausleihen | MSB Inventar" }] }),
})

function AllLendingsPage() {
  const lendings = Route.useLoaderData()
  const now = new Date()
  const overdue = lendings.filter(
    (lending) => !isAnnounced(lending, now) && isOverdue(lending, now),
  ).length
  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <h1 className="text-2xl font-bold">Alle Ausleihen</h1>
      <CollectedToLend />
      {lendings.length === 0 ? (
        <p className="text-muted-foreground">Gerade ist nichts ausgeliehen.</p>
      ) : (
        <>
          <p className="text-muted-foreground">
            {lendings.length} ausgeliehen oder angekündigt
            {overdue > 0 && `, ${overdue} überfällig`}. Die als Nächstes
            fälligen stehen oben, die angekündigten danach.
          </p>
          <LendingList
            lendings={lendings}
            row={(lending) => <LendingRow lending={lending} now={now} />}
            line={(lending) => <DueText lending={lending} />}
            who={({ borrower }) => `Bei ${borrowerName(borrower)}`}
          />
        </>
      )}
    </div>
  )
}

function LendingRow({ lending, now }: { lending: AnyLending; now: Date }) {
  const { item, dueAt, borrower } = lending
  const announced = isAnnounced(lending, now)
  const overdue = !announced && isOverdue({ dueAt }, now)
  return (
    <div
      className={`grid gap-1 rounded-xl border bg-card p-2 ${overdue ? "border-warning" : ""}`}
    >
      <div className="flex items-center gap-1">
        <Link
          to="/i/$itemId"
          params={{ itemId: item.id.toString() }}
          className="flex min-w-0 flex-1 items-center gap-3 hover:underline"
        >
          <ItemThumb item={item} />
          <span className="grid min-w-0">
            <span className="font-semibold wrap-anywhere">{item.name}</span>
            <span
              className={`text-sm ${overdue ? "font-medium text-warning" : "text-muted-foreground"}`}
            >
              {lendingLine(lending, now)}
            </span>
          </span>
        </Link>
        {announced ? (
          <CancelLendingButton
            lendingId={lending.id}
            className="h-11 shrink-0"
            label={`${item.name} absagen`}
          >
            Absagen
          </CancelLendingButton>
        ) : (
          <ChangeDueDialog lending={lending} />
        )}
      </div>
      <p className="text-sm">
        <BorrowerLine borrower={borrower} />
      </p>
    </div>
  )
}
