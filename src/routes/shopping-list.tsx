import { ItemRowLink } from "@components/item/ItemRowLink"
import { PlacePath } from "@components/item/PlacePath"
import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  ExternalLinkIcon,
  LinkIcon,
  PackageCheckIcon,
  TruckIcon,
} from "lucide-react"
import {
  fetchShoppingList,
  setItemOrdered,
  setItemUsedUp,
  undoRefill,
} from "@/src/actions/itemActions"
import { requireLogin } from "@/src/lib/access"
import { bonnDay } from "@/src/lib/bonnTime"
import { formatShortDay } from "@/src/lib/formatMoment"
import { titleHead } from "@/src/lib/pageTitle"
import { placeText } from "@/src/lib/searchResultsText"
import { shoppingParts, shopsOf } from "@/src/lib/shoppingList"

// What to buy for the space: the used-up consumables, with where they were
// bought, to tick off as ordered and as refilled (STOCK-002)
export const Route = createFileRoute("/shopping-list")({
  component: ShoppingListPage,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: () => fetchShoppingList(),
  head: () => titleHead("Einkaufsliste"),
})

type Entry = Awaited<ReturnType<typeof fetchShoppingList>>[number]

function ShoppingListPage() {
  const { toGet, ordered } = shoppingParts(Route.useLoaderData())
  return (
    <div className="mx-auto grid max-w-128 gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">Einkaufsliste</h1>
        <p className="text-muted-foreground">
          {toGet.length + ordered.length === 0
            ? "Nichts zu besorgen."
            : `${toGet.length} zu besorgen, ${ordered.length} bestellt. Was am längsten leer ist, steht oben.`}
        </p>
      </div>
      <Part title="Zu besorgen" entries={toGet} />
      <Part title="Bestellt" entries={ordered} />
    </div>
  )
}

function Part({ title, entries }: { title: string; entries: Entry[] }) {
  if (entries.length === 0) return null
  return (
    <section aria-label={title} className="grid gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="divide-y rounded-lg border">
        {entries.map((entry) => (
          <ShoppingRow key={entry.id} entry={entry} />
        ))}
      </ul>
    </section>
  )
}

/** One used-up item: what it is, where to buy it, and what was done */
function ShoppingRow({ entry }: { entry: Entry }) {
  const place = placeText(entry.locationName, entry.locationPath)
  const madeBy = [entry.manufacturer, entry.model].filter(Boolean).join(" ")
  return (
    <li className="grid gap-3 p-3">
      <ItemRowLink item={entry}>
        {madeBy && (
          <span className="text-sm text-muted-foreground">{madeBy}</span>
        )}
        {place && (
          <PlacePath place={place} className="text-sm text-muted-foreground" />
        )}
        {entry.usedUpSince && (
          <span className="text-sm text-muted-foreground">
            Leer seit {formatShortDay(bonnDay(entry.usedUpSince))}
          </span>
        )}
      </ItemRowLink>
      {entry.reorderNote && (
        <p className="text-sm whitespace-pre-wrap wrap-anywhere">
          <span className="font-semibold">Notiz:</span> {entry.reorderNote}
        </p>
      )}
      <Shops entry={entry} />
      {entry.orderedSince && (
        <p className="text-sm font-semibold">
          Bestellt von {entry.orderedByName || "einem Konto ohne Namen"},{" "}
          {formatShortDay(bonnDay(entry.orderedSince))}
        </p>
      )}
      <RowActions entry={entry} />
    </li>
  )
}

function Shops({ entry }: { entry: Entry }) {
  const shops = shopsOf(entry.links)
  if (shops.length === 0) {
    // Saving the form comes back here
    return (
      <Button variant="outline" className="h-11 justify-self-start" asChild>
        <Link
          to="/items/add"
          search={{ itemId: entry.id, from: "shopping-list" }}
          aria-label={`Bezugsquelle eintragen für ${entry.name}`}
        >
          <LinkIcon />
          Bezugsquelle eintragen
        </Link>
      </Button>
    )
  }
  return (
    <div className="flex flex-wrap gap-2">
      {shops.map((shop) => (
        <Button key={shop.url} variant="outline" className="h-11" asChild>
          <a
            href={shop.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${entry.name} bei ${shop.name} kaufen`}
          >
            <ExternalLinkIcon />
            {shop.name}
          </a>
        </Button>
      ))}
    </div>
  )
}

/** "Bestellt" (or taking it back) and "Aufgefüllt", with undo */
function RowActions({ entry }: { entry: Entry }) {
  const { saving, save } = useSaveAndReload()
  const isOrdered = entry.orderedSince !== null

  const toggleOrdered = () =>
    save(
      () => setItemOrdered({ data: { itemId: entry.id, ordered: !isOrdered } }),
      isOrdered ? "Nicht mehr als bestellt vermerkt" : "Als bestellt vermerkt",
    )

  const refill = () =>
    save(
      () => setItemUsedUp({ data: { itemId: entry.id, usedUp: false } }),
      `„${entry.name}“ ist aufgefüllt`,
      undefined,
      {
        action: {
          label: "Rückgängig",
          onClick: () =>
            void save(
              () => undoRefill({ data: entry.id }),
              "Wieder auf der Liste",
              "Das ließ sich nicht rückgängig machen.",
            ),
        },
      },
    )

  return (
    <div className="flex flex-wrap gap-2 *:flex-1">
      <Button
        variant="secondary"
        className="h-11"
        disabled={saving}
        aria-pressed={isOrdered}
        onClick={toggleOrdered}
      >
        <TruckIcon />
        {isOrdered ? "Doch nicht bestellt" : "Bestellt"}
      </Button>
      <Button
        variant="secondary"
        className="h-11"
        disabled={saving}
        onClick={refill}
      >
        <PackageCheckIcon />
        Aufgefüllt
      </Button>
    </div>
  )
}
