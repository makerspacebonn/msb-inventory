import { ItemRowLink } from "@components/item/ItemRowLink"
import { ReturnItemButton } from "@components/item/ReturnItemButton"
import { CancelLendingButton } from "@components/lending/CancelLendingButton"
import { CollectedToLend } from "@components/lending/CollectedToLend"
import { DueText } from "@components/lending/DueText"
import { EndTogetherButton } from "@components/lending/EndTogetherButton"
import { LendingList } from "@components/lending/LendingList"
import { Button } from "@components/ui/button"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ScanLineIcon } from "lucide-react"
import { fetchMyLendings } from "@/src/actions/lendingActions"
import { requireLogin } from "@/src/lib/access"
import { byUrgency, isAnnounced } from "@/src/lib/lending"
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
      {lendings.some((lending) => !isAnnounced(lending, new Date())) && (
        <Button asChild variant="outline" className="h-11 justify-self-start">
          <Link to="/lendings/scan">
            <ScanLineIcon />
            Per Scan zurückgeben
          </Link>
        </Button>
      )}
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
          groupAction={([first]) =>
            first.together && (
              <EndTogetherButton
                together={first.together}
                announced={isAnnounced(first, new Date())}
              />
            )
          }
        />
      )}
    </div>
  )
}

function LendingRow({ lending }: { lending: MyLending }) {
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
