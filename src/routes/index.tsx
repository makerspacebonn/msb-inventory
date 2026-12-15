import { HelpWanted } from "@components/home/HelpWanted"
import { HomeSection, MoreLink } from "@components/home/HomeSection"
import { ItemSearch } from "@components/ItemSearch"
import { ItemRowLink } from "@components/item/ItemRowLink"
import { CollectedToLend } from "@components/lending/CollectedToLend"
import { MyLendingRow } from "@components/lending/MyLendingRow"
import { Thumb } from "@components/Thumb"
import { Button } from "@components/ui/button"
import { createFileRoute, Link } from "@tanstack/react-router"
import { PackageXIcon, SearchXIcon } from "lucide-react"
import {
  fetchAttention,
  fetchHelpWanted,
  fetchLendingCounts,
  fetchNewestItems,
} from "@/src/actions/homeActions"
import { fetchMyLendings } from "@/src/actions/lendingActions"
import { byUrgency } from "@/src/lib/lending"
import { titleHead } from "@/src/lib/pageTitle"
import type { Attention, HomeItem } from "@/src/repositories/HomeRepository"
import type { MyLending } from "@/src/repositories/LendingRepository"

// A starting point instead of totals: search, what concerns the user now,
// and small ways to keep the inventory useful (UX-058)
export const Route = createFileRoute("/")({
  head: () => titleHead("Startseite"),
  loader: async ({ context: { isLoggedIn, canManageLendings } }) => {
    const [attention, newest, lendings, help, lendingCounts] =
      await Promise.all([
        fetchAttention(),
        fetchNewestItems(),
        isLoggedIn ? fetchMyLendings() : null,
        isLoggedIn ? fetchHelpWanted() : null,
        canManageLendings ? fetchLendingCounts() : null,
      ])
    return {
      attention,
      newest,
      lendings: lendings && byUrgency(lendings, new Date()),
      help,
      lendingCounts,
    }
  },
  component: HomePage,
})

/** How many of the user's lendings the home page lists */
const LENDINGS_SHOWN = 3

function HomePage() {
  const { attention, newest, lendings, help, lendingCounts } =
    Route.useLoaderData()
  const { isLoggedIn, aiAvailable, seesLocations } = Route.useRouteContext()
  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 py-2 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-x-10">
      <div className="grid content-start gap-8">
        <SearchFirst
          isLoggedIn={isLoggedIn}
          photoSearch={isLoggedIn && aiAvailable}
          seesLocations={seesLocations}
        />
        {lendingCounts && <LendingsToManage {...lendingCounts} />}
        {lendings && lendings.length > 0 && <WithYou lendings={lendings} />}
        <CollectedToLend />
      </div>
      <div className="grid content-start gap-8">
        <MissingOrUsedUp attention={attention} />
        {help && <HelpWanted items={help} />}
        {!isLoggedIn && <WhyLogIn />}
      </div>
      <NewestItems items={newest} />
      <nav
        aria-label="Mehr"
        className="flex flex-wrap gap-x-6 border-t pt-3 md:col-span-2"
      >
        <MoreLink to="/most-viewed" search={{ period: "7" }}>
          Meistgesehen
        </MoreLink>
        {isLoggedIn && (
          <MoreLink to="/changelog" search={{ page: 1 }}>
            Änderungen
          </MoreLink>
        )}
        <MoreLink to="/stats" search={{ days: 30 }}>
          Statistik
        </MoreLink>
      </nav>
    </div>
  )
}

function SearchFirst({
  isLoggedIn,
  photoSearch,
  seesLocations,
}: {
  isLoggedIn: boolean
  photoSearch: boolean
  seesLocations: boolean
}) {
  return (
    <section aria-labelledby="home-search" className="grid gap-3">
      <h1 id="home-search" className="text-2xl font-bold md:text-3xl">
        {isLoggedIn ? "Was suchst du?" : "Was gibt es im MakerSpace Bonn?"}
      </h1>
      {!isLoggedIn && (
        <p className="text-muted-foreground">
          Finde Werkzeug, Maschinen und Material und sieh, wo es liegt.
        </p>
      )}
      <ItemSearch photoSearch={photoSearch} page />
      <div className="flex flex-wrap gap-2">
        {seesLocations && (
          <Button variant="secondary" className="h-11" asChild>
            <Link to="/locations">Orte durchstöbern</Link>
          </Button>
        )}
        <Button variant="secondary" className="h-11" asChild>
          <Link to="/items">Alle Items</Link>
        </Button>
        {/* Rarely needed, so here rather than above the results (UX-073) */}
        {isLoggedIn && (
          <Button variant="secondary" className="h-11" asChild>
            <Link to="/items" search={{ q: "ohne:ort" }}>
              Items ohne Ort
            </Link>
          </Button>
        )}
      </div>
    </section>
  )
}

/** The user's lendings, the most urgent first (LEND-001) */
function WithYou({ lendings }: { lendings: MyLending[] }) {
  return (
    <HomeSection
      id="home-with-you"
      title="Bei dir"
      more={
        <MoreLink to="/lendings">
          {lendings.length > LENDINGS_SHOWN
            ? `Alle ${lendings.length} Ausleihen`
            : "Meine Ausleihen"}
        </MoreLink>
      }
    >
      <ul className="grid gap-2">
        {lendings.slice(0, LENDINGS_SHOWN).map((lending) => (
          <li key={lending.id}>
            <MyLendingRow lending={lending} />
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}

/** Counts only: who has what stays on the lending admins' list (LEND-003) */
function LendingsToManage({
  overdue,
  dueToday,
}: {
  overdue: number
  dueToday: number
}) {
  return (
    <HomeSection
      id="home-manage-lendings"
      title="Ausleihen verwalten"
      more={<MoreLink to="/lendings/all">Alle Ausleihen</MoreLink>}
    >
      {overdue === 0 && dueToday === 0 ? (
        <p className="text-muted-foreground">
          Nichts überfällig, heute ist nichts fällig.
        </p>
      ) : (
        <dl className="grid grid-cols-2 gap-2">
          <Count label="überfällig" value={overdue} urgent={overdue > 0} />
          <Count label="heute fällig" value={dueToday} />
        </dl>
      )}
      <Button variant="secondary" className="h-11 justify-self-start" asChild>
        <Link to="/lendings/all/scan">Per Scan zurücknehmen</Link>
      </Button>
    </HomeSection>
  )
}

function Count({
  label,
  value,
  urgent = false,
}: {
  label: string
  value: number
  urgent?: boolean
}) {
  return (
    <div
      className={`flex flex-col-reverse rounded-lg p-3 ${urgent ? "bg-destructive-surface text-destructive" : "bg-muted"}`}
    >
      <dt className="font-semibold">{label}</dt>
      <dd className="text-3xl font-bold leading-tight">{value}</dd>
    </div>
  )
}

const REPORT = {
  missing: { label: "Vermisst", Icon: SearchXIcon },
  usedUp: { label: "Leer", Icon: PackageXIcon },
} as const

/** Items reported missing or used up, so anyone who sees one can say so */
function MissingOrUsedUp({ attention }: { attention: Attention }) {
  const { missing, usedUp, newest } = attention
  if (newest.length === 0) return null
  return (
    <HomeSection
      id="home-missing"
      title="Fehlt oder ist leer"
      more={
        <span className="flex gap-x-4">
          {missing > 0 && (
            <MoreLink to="/items" search={{ q: "ist:vermisst" }}>
              {missing} vermisst
            </MoreLink>
          )}
          {usedUp > 0 && (
            <MoreLink to="/items" search={{ q: "ist:leer" }}>
              {usedUp} leer
            </MoreLink>
          )}
        </span>
      }
    >
      <p className="text-muted-foreground">
        Gesehen oder nachgefüllt? Sag es auf der Seite des Items.
      </p>
      <ul className="divide-y rounded-xl border bg-card px-3">
        {newest.map((item) => {
          const { label, Icon } = REPORT[item.kind]
          return (
            <li key={item.id}>
              <ItemRowLink item={item} className="py-2">
                <span className="flex items-center gap-1 text-sm font-medium text-warning">
                  <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                  {label}
                </span>
              </ItemRowLink>
            </li>
          )
        })}
      </ul>
    </HomeSection>
  )
}

function NewestItems({ items }: { items: HomeItem[] }) {
  if (items.length === 0) return null
  return (
    <HomeSection
      id="home-newest"
      title="Neu im Space"
      more={<MoreLink to="/items">Alle Items</MoreLink>}
      className="md:col-span-2"
    >
      <ul className="grid grid-cols-3 gap-3 md:grid-cols-6">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              to="/i/$itemId"
              params={{ itemId: item.id.toString() }}
              className="group grid gap-1"
            >
              <Thumb
                folder="items"
                imagePath={item.imagePath}
                size="tile"
                sizes="(min-width: 768px) 160px, 33vw"
              />
              <span className="line-clamp-2 text-sm font-medium wrap-anywhere group-hover:underline">
                {item.name}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </HomeSection>
  )
}

function WhyLogIn() {
  return (
    <section
      aria-labelledby="home-login"
      className="dark grid gap-3 rounded-xl bg-sidebar p-5 text-sidebar-foreground"
    >
      <h2 id="home-login" className="text-lg font-semibold">
        Mitglied im MakerSpace?
      </h2>
      <p>
        Melde dich an, um Dinge auszuleihen, neue einzutragen und zu melden,
        wenn etwas fehlt.
      </p>
      <Button className="h-11 justify-self-start" asChild>
        <Link to="/login">Anmelden</Link>
      </Button>
    </section>
  )
}
