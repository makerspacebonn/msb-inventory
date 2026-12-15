import { SearchStatus } from "@components/SearchStatus"
import { Thumb } from "@components/Thumb"
import { Input } from "@components/ui/input"
import { Link, useMatch, useNavigate } from "@tanstack/react-router"
import { CameraIcon, SearchIcon } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { searchItems } from "@/src/actions/itemActions"
import { countSearch } from "@/src/actions/statsActions"
import type { Item } from "@/src/app/types"
import { useSearch } from "@/src/hooks/useSearch"
import { parseSearchQuery, refineSearch } from "@/src/lib/searchQuery"

const MAX_RESULTS = 6

// The item search, in the header. Shows the best matches while typing;
// Enter or "Alle Ergebnisse anzeigen" opens the full search on /items.
// On the results page the field shows the search's text, and a changed
// text keeps the active filters (UX-070).
// With `photoSearch`, a camera at its end starts the photo search (UX-051).
// `page`: the large field at the top of the home page (UX-058)
export function ItemSearch({
  photoSearch,
  page = false,
}: {
  photoSearch: boolean
  page?: boolean
}) {
  const activeSearch = useActiveSearch()
  const activeText = parseSearchQuery(activeSearch).text
  const [query, setQuery] = useState(activeText)
  const typed = query.trim()
  const fullQuery = refineSearch(activeSearch, typed)
  // Nothing to show for the text the results page already shows
  const changed = typed !== "" && typed !== activeText
  const search = useSearch(changed ? fullQuery : "", (q) =>
    searchItems({ data: q }),
  )
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const containerRef = useRef<HTMLFormElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelId = useId()

  // Follow the results page: its text, or empty on every other page. Not
  // on the first render, which keeps what was typed before the page started
  const shownText = useRef(activeText)
  useEffect(() => {
    if (shownText.current === activeText) return
    shownText.current = activeText
    setQuery(activeText)
    setOpen(false)
  }, [activeText])

  // Close the results when clicking anywhere else
  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [open])

  const reset = () => {
    setQuery("")
    setOpen(false)
  }

  const showAllResults = async () => {
    if (!fullQuery) return
    setOpen(false)
    // Closes the keyboard on a phone, so the results can be seen
    inputRef.current?.blur()
    void countSearch()
    await navigate({ to: "/items", search: { q: fullQuery } })
  }

  const showPanel = open && changed

  return (
    <search className={page ? "block w-full" : "flex-1 min-w-0 md:mx-4"}>
      <form
        ref={containerRef}
        className="relative"
        onSubmit={(e) => {
          e.preventDefault()
          void showAllResults()
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && showPanel) {
            setOpen(false)
            inputRef.current?.focus()
          }
        }}
      >
        <SearchIcon
          className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          type="search"
          aria-label="Items suchen"
          aria-controls={panelId}
          aria-expanded={showPanel}
          placeholder={page ? "Item, Ort oder ID" : "Suchen..."}
          className={cn(
            photoSearch ? "pr-11 pl-9" : "pl-9",
            page ? "h-13 text-lg" : APP_BAR_FIELD,
          )}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
        />
        {photoSearch && <PhotoSearchLink />}

        {showPanel && (
          <div
            id={panelId}
            className={cn(
              "seitenfarben text-foreground z-50 rounded-lg border bg-floating shadow-lg overflow-hidden",
              page
                ? "absolute inset-x-0 top-full mt-1"
                : "fixed inset-x-2 top-14 md:absolute md:inset-x-0 md:top-full md:mt-1",
            )}
          >
            {search.kind !== "found" ? (
              <SearchStatus search={search} className="p-3 text-sm" />
            ) : search.results.length === 0 ? (
              <p className="p-3 text-sm text-muted-foreground">
                Keine Items gefunden
              </p>
            ) : (
              <ul aria-label="Suchergebnisse">
                {search.results.slice(0, MAX_RESULTS).map((item) => (
                  <li key={item.id}>
                    <SearchResult item={item} onOpen={reset} />
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/items"
              search={{ q: fullQuery }}
              onClick={() => {
                setOpen(false)
                void countSearch()
              }}
              className="block border-t p-3 text-center text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
            >
              Alle Ergebnisse anzeigen
            </Link>
          </div>
        )}
      </form>
    </search>
  )
}

/** The query of the search results page, or "" on any other page */
function useActiveSearch(): string {
  const results = useMatch({ from: "/items/", shouldThrow: false })
  return results?.search.q ?? ""
}

// The styleguide's search field in the app bar: Tanne Feld with the bar's line
const APP_BAR_FIELD =
  "bg-(--leiste-feld) border-(--leiste-linie) text-(--leiste-text) placeholder:text-(--leiste-leise) shadow-none"

/** Starts the photo search from the end of the field (UX-051) */
function PhotoSearchLink() {
  return (
    <Link
      to="/items/photo"
      aria-label="Mit Foto suchen"
      title="Mit Foto suchen"
      className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CameraIcon className="size-5" aria-hidden="true" />
    </Link>
  )
}

/** One match below the field: photo, name and place */
function SearchResult({ item, onOpen }: { item: Item; onOpen: () => void }) {
  return (
    <Link
      to="/i/$itemId"
      params={{ itemId: item.id.toString() }}
      onClick={onOpen}
      className="flex items-center gap-3 p-2 hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
    >
      <Thumb folder="items" imagePath={item.imagePath} size="sm" />
      <span className="min-w-0">
        <span className="block truncate font-medium">{item.name}</span>
        {item.locationName && (
          <span className="block truncate text-sm text-muted-foreground">
            {item.locationName}
          </span>
        )}
      </span>
    </Link>
  )
}
