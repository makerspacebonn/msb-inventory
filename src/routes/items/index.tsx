import { ItemList } from "@components/ItemList"
import { ItemRows } from "@components/ItemRows"
import { SearchRanking } from "@components/SearchRanking"
import { NothingFound } from "@components/search/NothingFound"
import { Pending } from "@components/search/Pending"
import { Badge, badgeVariants } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { createFileRoute, Link } from "@tanstack/react-router"
import {
  MapPinOffIcon,
  MapPinPlusIcon,
  PackageXIcon,
  PlusIcon,
  SearchXIcon,
  XIcon,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import {
  fetchPaginatedItems,
  fetchWayOuts,
  searchItems,
} from "@/src/actions/itemActions"
import { fetchAlsoSearched } from "@/src/actions/synonymActions"
import type { Item, PaginatedResult } from "@/src/app/types"
import { useAuth } from "@/src/context/AuthContext"
import { pageTitle } from "@/src/lib/pageTitle"
import {
  buildSearchQuery,
  narrowingTags,
  type ParsedSearch,
  parseSearchQuery,
  type SearchFlag,
} from "@/src/lib/searchQuery"
import type { CountedWayOut } from "@/src/lib/searchWayOuts"

export const Route = createFileRoute("/items/")({
  component: RouteComponent,
  // Optional ?q= search term, set by the search bar in the header. The
  // router reads "?q=1585" as a number, so an item ID comes as one (UX-048)
  validateSearch: (search: Record<string, unknown>): { q?: string } => {
    const q = typeof search.q === "number" ? String(search.q) : search.q
    return {
      q: typeof q === "string" && q.trim() !== "" ? q.trim() : undefined,
    }
  },
  loaderDeps: ({ search: { q } }) => ({ q }),
  loader: async ({ deps: { q } }) => {
    if (q) {
      const [results, alsoSearched] = await Promise.all([
        searchItems({ data: q }),
        fetchAlsoSearched({ data: q }),
      ])
      // Nothing found: how many each way out would find (UX-072)
      const ways = results.length === 0 ? await fetchWayOuts({ data: q }) : []
      return { q, results, alsoSearched, ways }
    }
    return {
      q: undefined,
      firstPage: await fetchPaginatedItems({ data: { page: 1, pageSize: 24 } }),
    }
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData?.q
          ? pageTitle(`Suche "${loaderData.q}" | Items`)
          : pageTitle("Items"),
      },
    ],
  }),
})

/** The filters that hold values, each shown as a chip per value */
const LIST_FILTERS: {
  list: "categories" | "tags" | "properties"
  label: string
}[] = [
  { list: "categories", label: "Kategorie" },
  { list: "tags", label: "Schlagwort" },
  { list: "properties", label: "Eigenschaft" },
]

const FLAG_FILTERS: {
  flag: SearchFlag
  label: string
  linkLabel: string
  icon: typeof XIcon
}[] = [
  {
    flag: "withoutLocation",
    label: "Ohne Ort",
    linkLabel: "Nur Items ohne Ort anzeigen",
    icon: MapPinOffIcon,
  },
  {
    flag: "missing",
    label: "Vermisst",
    linkLabel: "Nur vermisste Items anzeigen",
    icon: SearchXIcon,
  },
  {
    flag: "usedUp",
    label: "Leer",
    linkLabel: "Nur leere Items anzeigen",
    icon: PackageXIcon,
  },
]

const NO_FILTERS = parseSearchQuery("")

function RouteComponent() {
  const data = Route.useLoaderData()

  if (data.q !== undefined) {
    return (
      <SearchResults
        q={data.q}
        results={data.results}
        alsoSearched={data.alsoSearched}
        ways={data.ways}
      />
    )
  }
  return <AllItems firstPage={data.firstPage} />
}

function SearchResults({
  q,
  results,
  alsoSearched,
  ways,
}: {
  q: string
  results: Item[]
  /** Synonyms of the searched words (UX-062) */
  alsoSearched: string[]
  /** Changed searches that may find something, when nothing was found */
  ways: CountedWayOut[]
}) {
  const { isLoggedIn } = useAuth()
  const parsed = parseSearchQuery(q)
  const { text, tags, withoutLocation } = parsed
  const resultCount = `${results.length} Ergebnis${results.length !== 1 ? "se" : ""}`
  const narrowing = narrowingTags(results, tags)
  const searchWith = (changes: Partial<ParsedSearch>) =>
    buildSearchQuery({ ...parsed, ...changes }) || undefined

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <p className="min-w-0 text-sm text-muted-foreground wrap-anywhere">
          {text ? `${resultCount} für "${text}"` : resultCount}
        </p>
        {alsoSearched.length > 0 && (
          <p className="basis-full text-sm text-muted-foreground wrap-anywhere">
            Auch gesucht: {alsoSearched.join(", ")}
          </p>
        )}
        {FLAG_FILTERS.filter(({ flag }) => parsed[flag]).map(
          ({ flag, label }) => (
            <FilterChip
              key={flag}
              label={label}
              removeLabel={`Filter "${label}" entfernen`}
              searchWithout={searchWith({ [flag]: false })}
            />
          ),
        )}
        <FlagFilterLinks parsed={parsed} />
        {LIST_FILTERS.flatMap(({ list, label }) =>
          parsed[list].map((value) => (
            <FilterChip
              key={`${list}:${value}`}
              label={`${label}: ${value}`}
              removeLabel={`${label}-Filter "${value}" entfernen`}
              searchWithout={searchWith({
                [list]: parsed[list].filter((v) => v !== value),
              })}
            />
          )),
        )}
        {tags.length > 1 && (
          <Button variant="ghost" size="sm" asChild>
            <Link to="/items" search={{ q: searchWith({ tags: [] }) }}>
              <XIcon className="h-4 w-4 mr-1" />
              Alle Schlagwort-Filter entfernen
            </Link>
          </Button>
        )}
        <Button variant="ghost" size="sm" asChild>
          <Link to="/items">
            <XIcon className="h-4 w-4 mr-1" />
            Alle Items anzeigen
          </Link>
        </Button>
      </div>
      {narrowing.length > 0 && (
        <nav
          aria-label="Nach Schlagwort eingrenzen"
          className="flex flex-wrap items-center gap-x-2 gap-y-4 mb-6"
        >
          <span className="text-sm text-muted-foreground">Eingrenzen:</span>
          {narrowing.map((tag) => (
            <Link
              key={tag}
              to="/items"
              search={{ q: searchWith({ tags: [...tags, tag] }) }}
              aria-label={`Nach Schlagwort "${tag}" eingrenzen`}
              className={cn(
                badgeVariants({ variant: "outline" }),
                "touch-area py-1 font-normal text-muted-foreground hover:border-brand hover:bg-brand hover:text-brand-foreground",
              )}
            >
              <PlusIcon className="h-3 w-3 mr-1" />
              {tag}
            </Link>
          ))}
        </nav>
      )}
      <Pending>
        {results.length === 0 ? (
          <NothingFound q={q} ways={ways} />
        ) : (
          <ItemRows
            items={results}
            renderAction={
              withoutLocation && isLoggedIn
                ? (item) => <AssignLocationButton item={item} listQuery={q} />
                : undefined
            }
          />
        )}
      </Pending>
      {import.meta.env.DEV && <SearchRanking q={q} />}
    </>
  )
}

// Links that narrow the list to items that need attention, except for the
// filters that are already on
function FlagFilterLinks({ parsed }: { parsed: ParsedSearch }) {
  return FLAG_FILTERS.filter(({ flag }) => !parsed[flag]).map(
    ({ flag, label, linkLabel, icon: Icon }) => (
      <Button key={flag} variant="outline" size="sm" asChild>
        <Link
          to="/items"
          search={{ q: buildSearchQuery({ ...parsed, [flag]: true }) }}
          aria-label={linkLabel}
        >
          <Icon />
          {label}
        </Link>
      </Button>
    ),
  )
}

// Opens the location picker, which returns to this list afterwards
function AssignLocationButton({
  item,
  listQuery,
}: {
  item: Item
  listQuery: string
}) {
  return (
    <Button variant="secondary" className="h-11" asChild>
      <Link
        to="/items/$itemId/location/add"
        params={{ itemId: item.id.toString() }}
        search={{ list: listQuery }}
        aria-label={`Ort zuweisen für ${item.name}`}
      >
        <MapPinPlusIcon />
        Ort zuweisen
      </Link>
    </Button>
  )
}

// An active search filter with a button that removes just this filter
function FilterChip({
  label,
  removeLabel,
  searchWithout,
}: {
  label: string
  removeLabel: string
  searchWithout: string | undefined
}) {
  return (
    <Badge variant="secondary" className="gap-1 pr-1 font-normal">
      {label}
      <Link
        to="/items"
        search={{ q: searchWithout }}
        aria-label={removeLabel}
        className="touch-area rounded-sm p-0.5 hover:bg-muted-foreground/20"
      >
        <XIcon className="h-4 w-4" />
      </Link>
    </Badge>
  )
}

function AllItems({ firstPage }: { firstPage: PaginatedResult<Item> }) {
  const [items, setItems] = useState<Item[]>(firstPage.items)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(firstPage.page < firstPage.totalPages)
  const [isLoading, setIsLoading] = useState(false)

  // Start over when the loader delivers a fresh first page
  useEffect(() => {
    setItems(firstPage.items)
    setPage(1)
    setHasMore(firstPage.page < firstPage.totalPages)
  }, [firstPage])

  const loadMore = useCallback(async () => {
    if (isLoading || !hasMore) return

    setIsLoading(true)
    try {
      const nextPage = page + 1
      const result = await fetchPaginatedItems({
        data: { page: nextPage, pageSize: 24 },
      })
      setItems((prev) => [...prev, ...result.items])
      setPage(nextPage)
      setHasMore(nextPage < result.totalPages)
    } catch (error) {
      // biome-ignore lint/suspicious/noConsole: runs in the browser
      console.error("Failed to load more items:", error)
    } finally {
      setIsLoading(false)
    }
  }, [isLoading, hasMore, page])

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <FlagFilterLinks parsed={NO_FILTERS} />
      </div>
      <ItemList
        items={items}
        infiniteScroll={{ hasMore, isLoading, onLoadMore: loadMore }}
      />
    </>
  )
}
