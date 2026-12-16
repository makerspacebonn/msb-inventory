import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@components/ui/dialog"
import { Input } from "@components/ui/input"
import { Link } from "@tanstack/react-router"
import { CheckIcon, PlusIcon, SlidersHorizontalIcon, XIcon } from "lucide-react"
import { type ReactNode, useState } from "react"
import { cn } from "@/lib/utils"
import {
  type Facet,
  matchingFacets,
  type SearchFacets,
} from "@/src/lib/searchFacets"
import {
  buildSearchQuery,
  type ParsedSearch,
  parseSearchQuery,
  type SearchFlag,
} from "@/src/lib/searchQuery"
import { activeFilters } from "@/src/lib/searchWayOuts"

// Narrowing a search (UX-073): the active filters in one highlighted row,
// one swipeable row of suggestions with counts, and everything else behind
// "Mehr…". Every choice is a link, so it is in the address and back
// undoes it

const CHIP_SHAPE =
  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm whitespace-nowrap"
// A chip that is a control itself; rows of them need 12 px between them, so
// the 44 px touch areas don't overlap
const CHIP = `touch-area ${CHIP_SHAPE}`

/** The active filters, each removable, and one reset that keeps the text */
export function ActiveFilters({ q }: { q: string }) {
  const filters = activeFilters(q)
  if (filters.length === 0) return null
  const { text } = parseSearchQuery(q)
  return (
    <ul
      aria-label="Aktive Filter"
      className="flex flex-wrap items-center gap-x-3 gap-y-3"
    >
      {filters.map(({ label, queryWithout }) => (
        <li
          key={label}
          className={cn(
            CHIP_SHAPE,
            "border-brand-text bg-brand-surface pr-1 font-bold",
          )}
        >
          <CheckIcon className="size-4 text-brand-text" aria-hidden="true" />
          {label}
          <Link
            to="/items"
            search={{ q: queryWithout || undefined }}
            aria-label={`Filter ${label} entfernen`}
            className="touch-area grid size-6 place-items-center rounded-full hover:bg-muted"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Link>
        </li>
      ))}
      {filters.length > 1 && (
        <li>
          <Link
            to="/items"
            search={{ q: text || undefined }}
            className="inline-flex min-h-11 items-center px-1 text-sm text-brand-text underline underline-offset-2"
          >
            Filter zurücksetzen
          </Link>
        </li>
      )}
    </ul>
  )
}

/**
 * One row that swipes sideways on a phone: "Mehr…" first, then the
 * suggested tags with how many results each keeps
 */
export function NarrowRow({
  q,
  facets,
  suggestions,
  leading,
}: {
  q: string
  facets: SearchFacets
  suggestions: Facet[]
  /** Chips before the tags, e.g. categories on the list of all items */
  leading?: Facet[]
}) {
  const parsed = parseSearchQuery(q)
  return (
    <nav
      aria-label="Eingrenzen"
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1.5 [scrollbar-width:none] md:mx-0 md:flex-wrap md:gap-y-3 md:px-0"
    >
      <MoreFilters q={q} parsed={parsed} facets={facets} />
      {leading?.map((facet) => (
        <FacetLink
          key={`cat:${facet.value}`}
          kind="Kategorie"
          facet={facet}
          query={withValue(parsed, "categories", facet.value)}
          className={CHIP}
        />
      ))}
      {suggestions.map((facet) => (
        <FacetLink
          key={facet.value}
          kind="Schlagwort"
          facet={facet}
          query={withValue(parsed, "tags", facet.value)}
          className={CHIP}
        />
      ))}
    </nav>
  )
}

const FLAGS: { flag: SearchFlag; label: string; offer: string }[] = [
  { flag: "withoutLocation", label: "Ohne Ort", offer: "Nur Items ohne Ort" },
  { flag: "missing", label: "Vermisst", offer: "Nur vermisste Items" },
  { flag: "usedUp", label: "Leer", offer: "Nur leere Items" },
  { flag: "withoutPhoto", label: "Ohne Bild", offer: "Nur Items ohne Bild" },
  {
    flag: "consumable",
    label: "Verbrauchsmaterial",
    offer: "Nur Verbrauchsmaterial",
  },
]

/** All tags, the categories and the states, full screen on a phone */
function MoreFilters({
  q,
  parsed,
  facets,
}: {
  q: string
  parsed: ParsedSearch
  facets: SearchFacets
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  // A chosen filter changes the search: then the choice is done
  const [openedFor, setOpenedFor] = useState(q)
  if (openedFor !== q) {
    setOpenedFor(q)
    setOpen(false)
    setTyped("")
  }
  const close = () => setOpen(false)
  const tags = matchingFacets(facets.tags, typed)
  const states = FLAGS.filter(
    ({ flag }) => parsed[flag] || facets.flags[flag] > 0,
  )
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(CHIP, "font-medium hover:bg-muted")}
      >
        <SlidersHorizontalIcon className="size-4" aria-hidden="true" />
        Mehr…
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-4 overflow-y-auto rounded-none border-0 p-4 sm:top-[10%] sm:left-1/2 sm:h-auto sm:max-h-[80dvh] sm:max-w-lg sm:-translate-x-1/2 sm:rounded-lg sm:border sm:p-6">
          <DialogTitle>Eingrenzen</DialogTitle>
          <DialogDescription className="sr-only">
            Zustand, Kategorie oder Schlagwort wählen. Die Zahl sagt, wie viele
            Items übrig bleiben.
          </DialogDescription>
          {states.length > 0 && (
            <Section title="Zustand">
              {states.map(({ flag, label, offer }) => (
                <Link
                  key={flag}
                  to="/items"
                  search={{
                    q:
                      buildSearchQuery({ ...parsed, [flag]: !parsed[flag] }) ||
                      undefined,
                  }}
                  onClick={close}
                  aria-label={
                    parsed[flag]
                      ? `Filter ${label} entfernen`
                      : `${offer} anzeigen`
                  }
                  className={cn(
                    ROW,
                    parsed[flag] && "bg-brand-surface font-bold",
                  )}
                >
                  {parsed[flag] && (
                    <CheckIcon
                      className="size-4 text-brand-text"
                      aria-hidden="true"
                    />
                  )}
                  <span className="flex-1">{label}</span>
                  {!parsed[flag] && <Count count={facets.flags[flag]} />}
                </Link>
              ))}
            </Section>
          )}
          {facets.categories.length > 0 && (
            <Section title="Kategorien">
              {facets.categories.map((facet) => (
                <FacetLink
                  key={facet.value}
                  kind="Kategorie"
                  facet={facet}
                  query={withValue(parsed, "categories", facet.value)}
                  className={ROW}
                  onClick={close}
                />
              ))}
            </Section>
          )}
          {facets.tags.length > 0 && (
            <Section title="Schlagworte">
              <Input
                type="search"
                aria-label="Schlagworte durchsuchen"
                placeholder="Schlagwort suchen"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="mb-1"
              />
              {tags.map((facet) => (
                <FacetLink
                  key={facet.value}
                  kind="Schlagwort"
                  facet={facet}
                  query={withValue(parsed, "tags", facet.value)}
                  className={ROW}
                  onClick={close}
                />
              ))}
              {tags.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  Kein Schlagwort passt.
                </p>
              )}
            </Section>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

const ROW =
  "flex min-h-11 items-center gap-2 rounded-md px-2 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-1">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

/** A tag or category that narrows the search, with how many results stay */
function FacetLink({
  kind,
  facet,
  query,
  className,
  onClick,
}: {
  kind: "Kategorie" | "Schlagwort"
  facet: Facet
  query: string
  className: string
  onClick?: () => void
}) {
  return (
    <Link
      to="/items"
      search={{ q: query }}
      onClick={onClick}
      aria-label={`Nach ${kind} „${facet.value}“ eingrenzen, ${facet.count} ${facet.count === 1 ? "Ergebnis" : "Ergebnisse"}`}
      className={cn(
        className,
        "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <PlusIcon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{facet.value}</span>
      <Count count={facet.count} />
    </Link>
  )
}

function Count({ count }: { count: number }) {
  return (
    <span className="text-sm text-muted-foreground tabular-nums">{count}</span>
  )
}

/** The search with one more category or tag */
function withValue(
  parsed: ParsedSearch,
  list: "categories" | "tags",
  value: string,
): string {
  return buildSearchQuery({ ...parsed, [list]: [...parsed[list], value] })
}
