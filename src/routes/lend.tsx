import { ItemThumb } from "@components/item/ItemThumb"
import { LendForm } from "@components/lending/LendForm"
import { Button } from "@components/ui/button"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { HouseIcon, XIcon } from "lucide-react"
import { fetchLendingCandidates, lendItems } from "@/src/actions/lendingActions"
import { useLendingList } from "@/src/hooks/useLendingList"
import { requireLogin } from "@/src/lib/access"
import { lendingListParam, parseLendingParam } from "@/src/lib/lendingList"

// Lending several items together, all or none: a set, or what was
// collected for an event (LEND-006). The items are in the address
export const Route = createFileRoute("/lend")({
  validateSearch: (search: Record<string, unknown>): { items: string } => ({
    items: lendingListParam(parseLendingParam(search.items)),
  }),
  beforeLoad: ({ context }) => requireLogin(context),
  loaderDeps: ({ search: { items } }) => ({ items }),
  loader: ({ deps: { items } }) =>
    fetchLendingCandidates({ data: { itemIds: parseLendingParam(items) } }),
  head: () => ({ meta: [{ title: "Zusammen ausleihen | MSB Inventar" }] }),
  component: LendTogetherPage,
})

function LendTogetherPage() {
  const items = Route.useLoaderData()
  const navigate = useNavigate()
  const list = useLendingList()
  const staying = items.filter(({ lendable }) => !lendable)

  /** Takes an item out of this lending, and out of the collected ones */
  const leaveOut = (id: number) => {
    list.remove([id])
    navigate({
      to: "/lend",
      search: {
        items: lendingListParam(
          items.map((item) => item.id).filter((other) => other !== id),
        ),
      },
      replace: true,
    })
  }

  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <h1 className="text-2xl font-bold">Zusammen ausleihen</h1>
      {items.length === 0 ? (
        <p className="text-muted-foreground">
          Noch nichts gesammelt. Sammeln kannst du auf der Seite eines Items,
          unter „Mehr“.
        </p>
      ) : (
        <>
          <p className="text-muted-foreground">
            Alle {items.length} gehen zusammen weg, für dieselbe Zeit. Es geht
            nur, wenn sie alle dann frei sind.
          </p>
          <ul aria-label="Items" className="grid gap-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-1 rounded-xl border bg-card pr-2"
              >
                <Link
                  to="/i/$itemId"
                  params={{ itemId: item.id.toString() }}
                  className="flex min-w-0 flex-1 items-center gap-3 p-2 hover:underline"
                >
                  <ItemThumb item={item} />
                  <span className="grid min-w-0">
                    <span className="font-semibold wrap-anywhere">
                      {item.name}
                    </span>
                    {!item.lendable && (
                      <span className="flex items-center gap-1 text-sm font-medium text-warning">
                        <HouseIcon className="size-4" aria-hidden="true" />
                        Bleibt im Space
                      </span>
                    )}
                  </span>
                </Link>
                <Button
                  variant="outline"
                  className="h-11 min-w-11 shrink-0"
                  aria-label={`${item.name} herausnehmen`}
                  onClick={() => leaveOut(item.id)}
                >
                  <XIcon />
                </Button>
              </li>
            ))}
          </ul>
          {staying.length > 0 ? (
            <p role="alert" className="font-medium text-warning">
              Nimm erst heraus, was im Space bleibt.
            </p>
          ) : (
            <LendForm
              items={items}
              lend={(wanted) =>
                lendItems({
                  data: { itemIds: items.map(({ id }) => id), ...wanted },
                })
              }
              onDone={() => {
                list.remove(items.map(({ id }) => id))
                navigate({ to: "/lendings" })
              }}
            />
          )}
        </>
      )}
    </div>
  )
}
