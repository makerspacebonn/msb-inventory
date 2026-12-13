import { ScanReturn } from "@components/lending/ScanReturn"
import { createFileRoute } from "@tanstack/react-router"
import { fetchMyLendings, returnItems } from "@/src/actions/lendingActions"
import { requireLogin } from "@/src/lib/access"
import { isAnnounced } from "@/src/lib/lending"
import { titleHead } from "@/src/lib/pageTitle"

// A member gives back several items by scanning their labels one after the
// other (LEND-011): collected first, given back together
export const Route = createFileRoute("/lendings_/scan")({
  component: ScanReturnPage,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: () => fetchMyLendings(),
  head: () => titleHead("Per Scan zurückgeben"),
})

function ScanReturnPage() {
  const mine = Route.useLoaderData()
  const now = new Date()
  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <h1 className="text-2xl font-bold">Per Scan zurückgeben</h1>
      {mine.every((lending) => isAnnounced(lending, now)) ? (
        <p className="text-muted-foreground">
          Du hast gerade nichts ausgeliehen.
        </p>
      ) : (
        <ScanReturn
          lendings={mine}
          texts={{
            intro:
              "Halte die Etiketten der Items, die du zurückbringst, nacheinander vor die Kamera.",
            notLent: (name) =>
              `${name} hast nicht du ausgeliehen. Es bleibt, wie es ist.`,
            announced: (name) => `${name} hast du noch nicht abgeholt.`,
            verb: "zurückgeben",
            done: "zurückgegeben",
          }}
          giveBack={(itemIds) => returnItems({ data: { itemIds } })}
          back="/lendings"
        />
      )}
    </div>
  )
}
