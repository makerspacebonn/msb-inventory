import { BorrowerLine } from "@components/item/ItemLent"
import { ItemRowLink } from "@components/item/ItemRowLink"
import { CancelLendingButton } from "@components/lending/CancelLendingButton"
import {
  ChangeDueDialog,
  ChangeTogetherDueDialog,
} from "@components/lending/ChangeDueDialog"
import { CollectedToLend } from "@components/lending/CollectedToLend"
import { DueText } from "@components/lending/DueText"
import { EndTogetherButton } from "@components/lending/EndTogetherButton"
import { LendingList } from "@components/lending/LendingList"
import { Button } from "@components/ui/button"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ScanLineIcon } from "lucide-react"
import { fetchAllLendings } from "@/src/actions/lendingActions"
import { requireLendingAdmin } from "@/src/lib/access"
import {
  borrowerName,
  byUrgency,
  isAnnounced,
  isOverdue,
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
      {lendings.some((lending) => !isAnnounced(lending, now)) && (
        <Button asChild variant="outline" className="h-11 justify-self-start">
          <Link to="/lendings/all/scan">
            <ScanLineIcon />
            Per Scan zurücknehmen
          </Link>
        </Button>
      )}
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
            groupAction={(group) => <GroupActions group={group} now={now} />}
          />
        </>
      )}
    </div>
  )
}

/**
 * For a whole group: take all back (LEND-008) and move their return
 * (LEND-009), or call off an announced one
 */
function GroupActions({ group, now }: { group: AnyLending[]; now: Date }) {
  const [first] = group
  if (!first.together) return null
  const announced = isAnnounced(first, now)
  return (
    <div className="flex flex-wrap gap-2 *:flex-1">
      <EndTogetherButton
        together={first.together}
        announced={announced}
        takeBack
      />
      {!announced && (
        <ChangeTogetherDueDialog
          together={first.together}
          count={group.length}
          dueAt={first.dueAt}
        />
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
        <ItemRowLink item={item}>
          <DueText lending={lending} now={now} className="text-sm" />
        </ItemRowLink>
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
