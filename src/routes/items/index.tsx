import { ItemList } from "@components/ItemList"
import { ItemRows } from "@components/ItemRows"
import { SearchRanking } from "@components/SearchRanking"
import { ActiveFilters, NarrowRow } from "@components/search/NarrowSearch"
import { NothingFound } from "@components/search/NothingFound"
import { Pending } from "@components/search/Pending"
import { Button } from "@components/ui/button"
import { createFileRoute, Link } from "@tanstack/react-router"
import { ImagePlusIcon, MapPinPlusIcon } from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import {
  fetchItemFacets,
  fetchPaginatedItems,
  fetchWayOuts,
  searchAllItems,
} from "@/src/actions/itemActions"
import { fetchAlsoSearched } from "@/src/actions/synonymActions"
import type { Item, PaginatedResult } from "@/src/app/types"
import { useAuth } from "@/src/context/AuthContext"
import { pageTitle } from "@/src/lib/pageTitle"
import {
  MAX_SUGGESTIONS,
  type SearchFacets,
  searchFacets,
  suggestedTags,
} from "@/src/lib/searchFacets"
import { parseSearchQuery } from "@/src/lib/searchQuery"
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
        searchAllItems({ data: q }),
        fetchAlsoSearched({ data: q }),
      ])
      // Nothing found: how many each way out would find (UX-072)
      const ways = results.length === 0 ? await fetchWayOuts({ data: q }) : []
      return { q, results, alsoSearched, ways }
    }
    const [firstPage, facets] = await Promise.all([
      fetchPaginatedItems({ data: { page: 1, pageSize: 24 } }),
      fetchItemFacets(),
    ])
    return { q: undefined, firstPage, facets }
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
  return <AllItems firstPage={data.firstPage} facets={data.facets} />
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
  const facets = searchFacets(results, parsed, alsoSearched)

  return (
    <>
      <div className="mb-4 grid gap-2">
        <p
          aria-live="polite"
          className="min-w-0 text-sm text-muted-foreground wrap-anywhere"
        >
          {resultsSummary(results.length, parsed.text)}
        </p>
        {alsoSearched.length > 0 && (
          <p className="text-sm text-muted-foreground wrap-anywhere">
            Auch gesucht: {alsoSearched.join(", ")}
          </p>
        )}
        <ActiveFilters q={q} />
        {results.length > 0 && (
          <NarrowRow
            q={q}
            facets={facets}
            suggestions={suggestedTags(facets, results.length)}
          />
        )}
      </div>
      <Pending>
        {results.length === 0 ? (
          <NothingFound q={q} ways={ways} />
        ) : (
          <ItemRows
            items={results}
            renderAction={
              isLoggedIn && (parsed.withoutLocation || parsed.withoutPhoto)
                ? (item) => (
                    <>
                      {parsed.withoutLocation && (
                        <AssignLocationButton item={item} listQuery={q} />
                      )}
                      {parsed.withoutPhoto && (
                        <AddPhotoButton item={item} listQuery={q} />
                      )}
                    </>
                  )
                : undefined
            }
          />
        )}
      </Pending>
      {import.meta.env.DEV && <SearchRanking q={q} />}
    </>
  )
}

/** "36 Ergebnisse für „akku“" */
function resultsSummary(count: number, text: string): string {
  const results = `${count} Ergebnis${count !== 1 ? "se" : ""}`
  return text ? `${results} für „${text}“` : results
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

// Opens the item's form with the photo at its top; saving returns to this
// list, so it can be worked through item by item (UX-010)
function AddPhotoButton({
  item,
  listQuery,
}: {
  item: Item
  listQuery: string
}) {
  return (
    <Button variant="secondary" className="h-11" asChild>
      <Link
        to="/items/add"
        search={{ itemId: item.id, list: listQuery }}
        aria-label={`Foto hinzufügen für ${item.name}`}
      >
        <ImagePlusIcon />
        Foto hinzufügen
      </Link>
    </Button>
  )
}

function AllItems({
  firstPage,
  facets,
}: {
  firstPage: PaginatedResult<Item>
  /** Most used tags and categories, and the on/off filters (UX-073) */
  facets: SearchFacets
}) {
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
      <div className="mb-4">
        <NarrowRow
          q=""
          facets={facets}
          leading={facets.categories.slice(0, 4)}
          suggestions={facets.tags.slice(0, MAX_SUGGESTIONS)}
        />
      </div>
      <ItemList
        items={items}
        infiniteScroll={{ hasMore, isLoading, onLoadMore: loadMore }}
      />
    </>
  )
}
