import { SearchStatus } from "@components/SearchStatus"
import { resultId, SearchResultList } from "@components/search/SearchResultList"
import { SearchStart } from "@components/search/SearchStart"
import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import { Link, useMatch, useNavigate } from "@tanstack/react-router"
import { CameraIcon, SearchIcon, XIcon } from "lucide-react"
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { searchItems } from "@/src/actions/itemActions"
import { countSearch } from "@/src/actions/statsActions"
import type { Item } from "@/src/app/types"
import { useAuth } from "@/src/context/AuthContext"
import { useIsPhone } from "@/src/hooks/useIsPhone"
import { useModalOutside } from "@/src/hooks/useModalOutside"
import { useRecentSearches } from "@/src/hooks/useRecentSearches"
import { useSearch } from "@/src/hooks/useSearch"
import { useSearchSheet } from "@/src/hooks/useSearchSheet"
import { useTouchScrollOnlyIn } from "@/src/hooks/useTouchScrollOnlyIn"
import { useVisibleViewport } from "@/src/hooks/useVisibleViewport"
import { parseSearchQuery, refineSearch } from "@/src/lib/searchQuery"
import {
  allResultsText,
  resultsAnnouncement,
} from "@/src/lib/searchResultsText"

/** Results below the field on a computer */
const DROPDOWN_RESULTS = 6
/** Results in the full-screen search on a phone (UX-071) */
const SHEET_RESULTS = 20

// The item search, in the header. Shows the best matches while typing;
// Enter or "Alle Ergebnisse anzeigen" opens the full search on /items.
// On the results page the field shows the search's text, and a changed
// text keeps the active filters (UX-070). On a phone it opens as a full
// screen of its own that works with the keyboard open (UX-071).
// With `photoSearch`, a camera at its end starts the photo search (UX-051).
// `page`: the large field at the top of the home page (UX-058)
export function ItemSearch({
  photoSearch,
  page = false,
}: {
  photoSearch: boolean
  page?: boolean
}) {
  const { isLoggedIn } = useAuth()
  const isPhone = useIsPhone()
  const sheet = useSearchSheet()
  const inSheet = isPhone && sheet.isOpen
  const recent = useRecentSearches()
  const navigate = useNavigate()
  const rootRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const sheetListRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const activeSearch = useActiveSearch()
  const activeText = parseSearchQuery(activeSearch).text
  const [query, setQuery] = useState(activeText)
  const [open, setOpen] = useState(false)
  const typed = query.trim()
  const fullQuery = refineSearch(activeSearch, typed)
  // Nothing to show for the text the results page already shows
  const changed = typed !== "" && typed !== activeText
  const search = useSearch(changed ? fullQuery : "", (q) =>
    searchItems({ data: q }),
  )
  const results = search.kind === "found" ? search.results : null
  const shown = (results ?? []).slice(
    0,
    inSheet ? SHEET_RESULTS : DROPDOWN_RESULTS,
  )
  const [activeIndex, setActiveIndex] = useState(-1)
  const showPanel = changed && (inSheet || open)
  const showCamera = photoSearch && !inSheet
  // Only with the results open, where clearing starts a new search
  const showClear = query !== "" && (inSheet || showPanel)

  useFollowResultsPage(activeText, setQuery, setOpen)
  useCloseOnOutsidePointer(rootRef, open && !inSheet, () => setOpen(false))
  useModalOutside(rootRef, inSheet)
  useTouchScrollOnlyIn(rootRef, sheetListRef, inSheet)
  const viewport = useVisibleViewport(inSheet)
  // New results: the arrow keys start from the field again
  const [indexedResults, setIndexedResults] = useState(results)
  if (indexedResults !== results) {
    setIndexedResults(results)
    setActiveIndex(-1)
  }

  const remember = (q: string) => {
    if (isLoggedIn && q) recent.add(q)
  }

  const showAllResults = async (q = fullQuery) => {
    if (!q) return
    setOpen(false)
    // Closes the keyboard on a phone, so the results can be seen
    inputRef.current?.blur()
    remember(q)
    void countSearch()
    await navigate({ to: "/items", search: { q }, replace: inSheet })
  }

  const openedResult = () => {
    if (changed) remember(fullQuery)
    setQuery("")
    setOpen(false)
  }

  const closeSheet = () => {
    inputRef.current?.blur()
    setQuery(activeText)
    sheet.close()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const step = arrowStep(event.key)
    if (step && showPanel && shown.length > 0) {
      event.preventDefault()
      setActiveIndex((index) =>
        Math.max(-1, Math.min(shown.length - 1, index + step)),
      )
      return
    }
    const active = shown[activeIndex]
    if (event.key === "Enter" && showPanel && active) {
      event.preventDefault()
      openedResult()
      void navigate({
        to: "/i/$itemId",
        params: { itemId: active.id.toString() },
        replace: inSheet,
      })
    }
  }

  const panelContent = (
    <PanelContent
      search={search}
      results={shown}
      listId={listId}
      activeIndex={activeIndex}
      replace={inSheet}
      onOpen={openedResult}
    />
  )
  const allResultsLink = (className: string) => (
    <Link
      to="/items"
      search={{ q: fullQuery }}
      replace={inSheet}
      onClick={() => {
        setOpen(false)
        remember(fullQuery)
        void countSearch()
      }}
      className={className}
    >
      {allResultsText(results?.length ?? null)}
    </Link>
  )

  return (
    <search
      ref={rootRef}
      {...(inSheet && {
        role: "dialog",
        "aria-modal": true,
        "aria-label": "Suche",
      })}
      style={inSheet ? viewport : undefined}
      className={cn(
        inSheet
          ? "seitenfarben fixed inset-x-0 top-0 z-[60] flex h-dvh flex-col overscroll-none bg-background text-foreground"
          : page
            ? "relative z-30 block w-full"
            : "flex-1 min-w-0 md:mx-4",
      )}
    >
      <form
        className={
          inSheet ? "flex items-center gap-2 border-b p-3" : "relative"
        }
        onSubmit={(e) => {
          e.preventDefault()
          void showAllResults()
        }}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return
          if (inSheet) closeSheet()
          else if (showPanel) {
            setOpen(false)
            inputRef.current?.focus()
          }
        }}
      >
        <div className="relative min-w-0 flex-1">
          <SearchIcon
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-label="Items suchen"
            aria-autocomplete="list"
            aria-controls={listId}
            aria-expanded={showPanel}
            aria-activedescendant={
              showPanel && activeIndex >= 0
                ? resultId(listId, activeIndex)
                : undefined
            }
            enterKeyHint="search"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={page ? "Item, Ort oder ID" : "Suchen..."}
            className={cn(
              // Room for the clear button and the camera at the end
              FIELD_END[Number(showClear) + Number(showCamera)],
              "pl-9 [&::-webkit-search-cancel-button]:appearance-none",
              inSheet ? "h-11" : page ? "h-13 text-lg" : APP_BAR_FIELD,
            )}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(true)
            }}
            onFocus={() => {
              setOpen(true)
              if (isPhone) sheet.open()
            }}
            onKeyDown={onKeyDown}
          />
          <span className="absolute inset-y-0 right-0 flex">
            {showClear && (
              <ClearButton
                onClear={() => {
                  setQuery("")
                  inputRef.current?.focus()
                }}
              />
            )}
            {showCamera && <PhotoSearchLink />}
          </span>
        </div>
        {inSheet && (
          <Button
            type="button"
            variant="ghost"
            className="h-11"
            onClick={closeSheet}
          >
            Abbrechen
          </Button>
        )}

        {showPanel && !inSheet && (
          <div
            className={cn(
              "seitenfarben text-foreground z-50 rounded-lg border bg-floating shadow-lg overflow-hidden",
              page
                ? "absolute inset-x-0 top-full mt-1"
                : "fixed inset-x-2 top-14 md:absolute md:inset-x-0 md:top-full md:mt-1",
            )}
          >
            {panelContent}
            {allResultsLink(
              "block border-t p-3 text-center text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none",
            )}
          </div>
        )}
      </form>

      {inSheet && (
        <>
          <div
            ref={sheetListRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          >
            {showPanel ? (
              panelContent
            ) : (
              <SearchStart
                recentSearches={isLoggedIn ? recent.searches : []}
                onRepeat={(q) => void showAllResults(q)}
                onForget={recent.remove}
                photoSearch={photoSearch}
              />
            )}
          </div>
          {showPanel && (
            <div className="border-t p-3">
              {allResultsLink(
                "flex h-12 w-full items-center justify-center rounded-md bg-primary font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              )}
            </div>
          )}
        </>
      )}

      <p role="status" className="sr-only">
        {showPanel && results ? resultsAnnouncement(results.length) : ""}
      </p>
    </search>
  )
}

/** The results, or what the search says while it runs or failed */
function PanelContent({
  search,
  results,
  listId,
  activeIndex,
  replace,
  onOpen,
}: {
  search: ReturnType<typeof useSearch<Item[]>>
  results: Item[]
  listId: string
  activeIndex: number
  replace: boolean
  onOpen: () => void
}) {
  if (search.kind !== "found") {
    return <SearchStatus search={search} className="p-3 text-sm" />
  }
  if (results.length === 0) {
    return (
      <p className="p-3 text-sm text-muted-foreground">Keine Items gefunden</p>
    )
  }
  return (
    <SearchResultList
      id={listId}
      items={results}
      activeIndex={activeIndex}
      replace={replace}
      onOpen={onOpen}
    />
  )
}

/** Which way an arrow key moves through the results; 0: not an arrow */
function arrowStep(key: string): number {
  if (key === "ArrowDown") return 1
  if (key === "ArrowUp") return -1
  return 0
}

/** The query of the search results page, or "" on any other page */
function useActiveSearch(): string {
  const results = useMatch({ from: "/items/", shouldThrow: false })
  return results?.search.q ?? ""
}

/**
 * Follows the results page: its text, or empty on every other page. Not on
 * the first render, which keeps what was typed before the page started
 */
function useFollowResultsPage(
  activeText: string,
  setQuery: (query: string) => void,
  setOpen: (open: boolean) => void,
) {
  const shownText = useRef(activeText)
  useEffect(() => {
    if (shownText.current === activeText) return
    shownText.current = activeText
    setQuery(activeText)
    setOpen(false)
  }, [activeText, setQuery, setOpen])
}

/** Closes the results below the field when clicking anywhere else */
function useCloseOnOutsidePointer(
  ref: React.RefObject<HTMLElement | null>,
  active: boolean,
  close: () => void,
) {
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!active) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) closeRef.current()
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [ref, active])
}

// The styleguide's search field in the app bar: Tanne Feld with the bar's line
const APP_BAR_FIELD =
  "bg-(--leiste-feld) border-(--leiste-linie) text-(--leiste-text) placeholder:text-(--leiste-leise) shadow-none"

/** Padding at the field's end for none, one or two buttons there */
const FIELD_END = ["pr-3", "pr-11", "pr-22"]

const END_BUTTON =
  "grid w-11 place-items-center text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"

/** Empties the field; the browser's own clear button isn't everywhere */
function ClearButton({ onClear }: { onClear: () => void }) {
  return (
    <button
      type="button"
      aria-label="Suche leeren"
      title="Suche leeren"
      onClick={onClear}
      className={`${END_BUTTON} rounded-md`}
    >
      <XIcon className="size-5" aria-hidden="true" />
    </button>
  )
}

/** Starts the photo search from the end of the field (UX-051) */
function PhotoSearchLink() {
  return (
    <Link
      to="/items/photo"
      aria-label="Mit Foto suchen"
      title="Mit Foto suchen"
      className="grid w-11 place-items-center rounded-r-md text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <CameraIcon className="size-5" aria-hidden="true" />
    </Link>
  )
}
