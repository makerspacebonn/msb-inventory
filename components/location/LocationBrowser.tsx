import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import type { Location } from "@server/app/types"
import {
  Loader2Icon,
  MapPinIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import { type ReactNode, useRef, useState } from "react"
import type { RecentLocation } from "@/lib/recent-locations"
import { cn } from "@/lib/utils"
import { searchLocations } from "@/src/actions/locationActions"
import { GRID_TILE_SIZES, imageUrl, responsiveImage } from "@/src/lib/imageUrls"
import { RecentLocationsList } from "./RecentLocationsList"

type LocationWithPath = Location & { path: string }

type LocationBrowserProps = {
  locations: Location[]
  locationPath: Location[]
  onLocationClick: (location: Location) => void
  onBreadcrumbClick: (index: number) => void // -1 = root
  isOpening?: boolean // a tapped location is still loading
  onStartCreate?: () => void
  // Receives the breadcrumb (null at the top level) to show inside it
  renderHeader?: (breadcrumb: ReactNode) => ReactNode
  renderFooter?: () => ReactNode
  // Recent locations props
  recentLocations?: RecentLocation[]
  onRecentLocationSelect?: (location: RecentLocation) => void
  onRecentLocationRemove?: (locationId: number) => void
  showRecentLocations?: boolean
}

export function LocationBrowser({
  locations,
  locationPath,
  onLocationClick,
  onBreadcrumbClick,
  isOpening = false,
  onStartCreate,
  renderHeader,
  renderFooter,
  recentLocations,
  onRecentLocationSelect,
  onRecentLocationRemove,
  showRecentLocations = false,
}: LocationBrowserProps) {
  const atRoot = locationPath.length === 0
  const [searchQuery, setSearchQuery] = useState("")
  const [searchResults, setSearchResults] = useState<LocationWithPath[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [searchFailed, setSearchFailed] = useState(false)
  // Only the newest search's answer counts: an older one may arrive later
  const latestSearch = useRef(0)

  const handleSearch = async (query: string) => {
    setSearchQuery(query)
    const search = ++latestSearch.current
    setSearchFailed(false)
    if (!query.trim()) {
      setSearchResults([])
      setIsSearching(false)
      return
    }
    setIsSearching(true)
    try {
      const results = await searchLocations({ data: query })
      if (search === latestSearch.current) setSearchResults(results)
    } catch {
      if (search === latestSearch.current) setSearchFailed(true)
    } finally {
      if (search === latestSearch.current) setIsSearching(false)
    }
  }

  const clearSearch = () => {
    latestSearch.current++
    setSearchQuery("")
    setSearchFailed(false)
    setIsSearching(false)
    setSearchResults([])
  }

  return (
    <>
      {/* Over the page, so it's seen wherever the tap was and moves nothing.
          Appears with a delay: on a fast connection it would only flicker */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center"
      >
        {isOpening && (
          <span className="flex items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm shadow-lg animate-in fade-in delay-200 fill-mode-backwards">
            <Loader2Icon className="w-4 h-4 animate-spin" />
            Ort wird geöffnet
          </span>
        )}
      </div>

      {/* Search input */}
      <div className="relative mb-3">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Location suchen..."
          className="pl-9 pr-11"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={clearSearch}
            aria-label="Suche leeren"
            className="absolute right-0 top-0 grid size-11 place-items-center text-muted-foreground hover:text-foreground"
          >
            <XIcon className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Search results */}
      {searchQuery && (
        <div className="mb-6">
          {isSearching ? (
            <p className="text-muted-foreground text-sm">Suche...</p>
          ) : searchFailed ? (
            <p role="alert" className="text-destructive text-sm">
              Die Suche hat nicht geklappt. Bitte versuch es noch einmal.
            </p>
          ) : searchResults.length > 0 ? (
            <div className="space-y-2">
              {searchResults.map((location) => (
                <button
                  type="button"
                  key={location.id}
                  className="w-full border rounded-lg p-3 flex items-center gap-3 hover:bg-muted transition-colors text-left"
                  onClick={() => {
                    clearSearch()
                    onLocationClick(location)
                  }}
                >
                  {location.imagePath ? (
                    <img
                      src={imageUrl("locations", location.imagePath, "s")}
                      loading="lazy"
                      alt=""
                      className="w-12 h-12 rounded-lg object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-card border-2 border-dashed border-muted-foreground flex items-center justify-center flex-shrink-0">
                      <MapPinIcon className="w-6 h-6 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-medium truncate">{location.name}</p>
                    <p className="text-sm text-muted-foreground truncate">
                      {location.path}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              Keine Ergebnisse gefunden
            </p>
          )}
        </div>
      )}

      {/* Recent locations - show when not searching */}
      {!searchQuery &&
        showRecentLocations &&
        recentLocations &&
        recentLocations.length > 0 &&
        onRecentLocationSelect &&
        onRecentLocationRemove && (
          <RecentLocationsList
            locations={recentLocations}
            onSelect={onRecentLocationSelect}
            onRemove={onRecentLocationRemove}
          />
        )}

      {/* Browse mode - only show when not searching */}
      {!searchQuery && (
        <>
          {renderHeader?.(
            locationPath.length > 0 ? (
              <Breadcrumb
                ancestors={locationPath.slice(0, -1)}
                onClick={onBreadcrumbClick}
              />
            ) : null,
          )}

          {/* Location grid. Inside a location, creating a sublocation is
              offered by the page next to its main action; at the top level
              there's no such place, so it sits next to the heading */}
          {(locations.length > 0 || (atRoot && onStartCreate)) && (
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-lg font-semibold">
                {atRoot ? "Alle Locations" : "Unterorte"}
              </h3>
              {atRoot && onStartCreate && (
                <NewLocationButton
                  onClick={onStartCreate}
                  disabled={isOpening}
                  size="sm"
                />
              )}
            </div>
          )}
          {locations.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-8">
              {locations.map((location) => (
                <button
                  type="button"
                  key={location.id}
                  className="border rounded-lg p-2 flex flex-col items-center gap-2 hover:bg-muted transition-colors"
                  onClick={() => onLocationClick(location)}
                >
                  {location.imagePath ? (
                    <img
                      {...responsiveImage(
                        "locations",
                        location.imagePath,
                        GRID_TILE_SIZES,
                      )}
                      loading="lazy"
                      alt=""
                      className="w-full aspect-square object-cover rounded-lg"
                    />
                  ) : (
                    <div className="w-full aspect-square rounded-2xl bg-card border-2 border-dashed border-muted-foreground flex items-center justify-center">
                      <MapPinIcon className="w-12 h-12 text-muted-foreground" />
                    </div>
                  )}
                  <span className="text-sm font-medium text-center">
                    {location.name}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Empty state */}
          {locations.length === 0 && !onStartCreate && atRoot && (
            <div className="text-center py-8 text-muted-foreground">
              <MapPinIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>Keine Locations vorhanden</p>
            </div>
          )}

          {renderFooter?.()}
        </>
      )}
    </>
  )
}

/** Path to the current location's parent; the current one is the heading */
function Breadcrumb({
  ancestors,
  onClick,
}: {
  ancestors: Location[]
  onClick: (index: number) => void // -1 = root
}) {
  const crumbs = [{ id: "start", name: "Start" }, ...ancestors]
  return (
    <nav aria-label="Pfad" className="-mt-2 mb-0 text-sm">
      <ol className="flex flex-wrap items-center gap-x-1 text-muted-foreground">
        {crumbs.map((crumb, i) => (
          <li key={crumb.id} className="flex items-center gap-1">
            {i > 0 && <span aria-hidden="true">&rarr;</span>}
            <button
              type="button"
              className="touch-area min-h-11 hover:text-foreground hover:underline"
              onClick={() => onClick(i - 1)}
            >
              {crumb.name}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** Starts creating a location below the current one */
export function NewLocationButton({
  onClick,
  disabled,
  size,
  className,
}: {
  onClick: () => void
  disabled?: boolean
  size?: "sm"
  className?: string
}) {
  return (
    <Button
      variant="outline"
      size={size}
      className={cn("disabled:delay-200", className)}
      disabled={disabled}
      onClick={onClick}
    >
      <PlusIcon className="w-4 h-4 mr-1" />
      Neue Location
    </Button>
  )
}
