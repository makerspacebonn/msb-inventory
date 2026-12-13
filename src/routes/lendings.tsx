import { ItemThumb } from "@components/item/ItemThumb"
import { ReturnItemButton } from "@components/item/ReturnItemButton"
import { CancelLendingButton } from "@components/lending/CancelLendingButton"
import { CollectedToLend } from "@components/lending/CollectedToLend"
import { DueText } from "@components/lending/DueText"
import { LendingList } from "@components/lending/LendingList"
import { createFileRoute, Link } from "@tanstack/react-router"
import { fetchMyLendings } from "@/src/actions/lendingActions"
import { requireLogin } from "@/src/lib/access"
import {
  byUrgency,
  isAnnounced,
  isOverdue,
  lendingLine,
} from "@/src/lib/lending"
import type { MyLending } from "@/src/repositories/LendingRepository"

// What the user has borrowed and not brought back yet (LEND-001), and
// what they announced (LEND-004)
export const Route = createFileRoute("/lendings")({
  component: MyLendingsPage,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: async () => byUrgency(await fetchMyLendings(), new Date()),
  head: () => ({ meta: [{ title: "Meine Ausleihen | MSB Inventar" }] }),
})

function MyLendingsPage() {
  const lendings = Route.useLoaderData()
  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <h1 className="text-2xl font-bold">Meine Ausleihen</h1>
      <CollectedToLend />
      {lendings.length === 0 ? (
        <p className="text-muted-foreground">
          Du hast gerade nichts ausgeliehen. Ausleihen kannst du auf der Seite
          eines Items, unter „Mehr“.
        </p>
      ) : (
        <LendingList
          lendings={lendings}
          row={(lending) => <LendingRow lending={lending} />}
          line={(lending) => <DueText lending={lending} />}
        />
      )}
    </div>
  )
}

function LendingRow({ lending }: { lending: MyLending }) {
  const { item } = lending
  const now = new Date()
  const overdue = !isAnnounced(lending, now) && isOverdue(lending, now)
  return (
    <div className="flex items-center gap-1 rounded-xl border bg-card pr-2">
      <Link
        to="/i/$itemId"
        params={{ itemId: item.id.toString() }}
        className="flex min-w-0 flex-1 items-center gap-3 p-2 hover:underline"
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
