import { ScanReturn } from "@components/lending/ScanReturn"
import { createFileRoute } from "@tanstack/react-router"
import { fetchAllLendings, takeBackItems } from "@/src/actions/lendingActions"
import { requireLendingAdmin } from "@/src/lib/access"
import { borrowerName, isAnnounced } from "@/src/lib/lending"
import { titleHead } from "@/src/lib/pageTitle"

// A lending admin takes back several items by scanning their labels,
// whoever had them, e.g. after an event of an external party (LEND-011)
export const Route = createFileRoute("/lendings_/all_/scan")({
  component: ScanTakeBackPage,
  beforeLoad: ({ context }) => requireLendingAdmin(context),
  loader: () => fetchAllLendings(),
  head: () => titleHead("Per Scan zurücknehmen"),
})

function ScanTakeBackPage() {
  const lendings = Route.useLoaderData()
  const now = new Date()
  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <h1 className="text-2xl font-bold">Per Scan zurücknehmen</h1>
      {lendings.every((lending) => isAnnounced(lending, now)) ? (
        <p className="text-muted-foreground">Gerade ist nichts ausgeliehen.</p>
      ) : (
        <ScanReturn
          lendings={lendings}
          texts={{
            intro:
              "Halte die Etiketten der Items, die zurückkommen, nacheinander vor die Kamera. Egal, wer sie ausgeliehen hat.",
            notLent: (name) => `${name} ist gerade nicht ausgeliehen.`,
            announced: (name) => `${name} ist noch nicht abgeholt.`,
            verb: "zurücknehmen",
            done: "zurückgenommen",
          }}
          detail={({ borrower }) => (
            <span className="text-sm">Bei {borrowerName(borrower)}</span>
          )}
          giveBack={(itemIds) => takeBackItems({ data: { itemIds } })}
          back="/lendings/all"
        />
      )}
    </div>
  )
}
