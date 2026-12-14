import { CollectedToLend } from "@components/lending/CollectedToLend"
import { DueText } from "@components/lending/DueText"
import { EndTogetherButton } from "@components/lending/EndTogetherButton"
import { LendingList } from "@components/lending/LendingList"
import { MyLendingRow } from "@components/lending/MyLendingRow"
import { ScanLink } from "@components/lending/ScanLink"
import { createFileRoute } from "@tanstack/react-router"
import { fetchMyLendings } from "@/src/actions/lendingActions"
import { requireLogin } from "@/src/lib/access"
import { byUrgency, isAnnounced } from "@/src/lib/lending"
import { titleHead } from "@/src/lib/pageTitle"

// What the user has borrowed and not brought back yet (LEND-001), and
// what they announced (LEND-004)
export const Route = createFileRoute("/lendings")({
  component: MyLendingsPage,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: async () => byUrgency(await fetchMyLendings(), new Date()),
  head: () => titleHead("Meine Ausleihen"),
})

function MyLendingsPage() {
  const lendings = Route.useLoaderData()
  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <h1 className="text-2xl font-bold">Meine Ausleihen</h1>
      <CollectedToLend />
      {lendings.some((lending) => !isAnnounced(lending, new Date())) && (
        <ScanLink to="/lendings/scan">Per Scan zurückgeben</ScanLink>
      )}
      {lendings.length === 0 ? (
        <p className="text-muted-foreground">
          Du hast gerade nichts ausgeliehen. Ausleihen kannst du auf der Seite
          eines Items, unter „Mehr“.
        </p>
      ) : (
        <LendingList
          lendings={lendings}
          row={(lending) => <MyLendingRow lending={lending} />}
          line={(lending) => <DueText lending={lending} />}
          groupAction={([first]) =>
            first?.together && (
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
