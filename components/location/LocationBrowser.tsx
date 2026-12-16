import { MarkerBadge } from "@components/photo/MarkerBadge"
import { SearchStatus } from "@components/SearchStatus"
import { Thumb } from "@components/Thumb"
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
import { type ReactNode, useState } from "react"
import type { RecentLocation } from "@/lib/recent-locations"
import { cn } from "@/lib/utils"
import { searchLocations } from "@/src/actions/locationActions"
import { useSearch } from "@/src/hooks/useSearch"
import { RecentLocationsList } from "./RecentLocationsList"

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
  /** Offers searching all locations; the location page only at the top */
  searchable?: boolean
  /** Marker numbers of sublocations on the photo above, by id (UX-077) */
  markerNumbers?: Map<number, number>
  /** Shows a sublocation's marker on that photo */
  onShowOnPhoto?: (location: Location) => void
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
  searchable = true,
  markerNumbers,
  onShowOnPhoto,
}: LocationBrowserProps) {
  const atRoot = locationPath.length === 0
  const [searchQuery, setSearchQuery] = useState("")
  const search = useSearch(searchQuery, (query) =>
    searchLocations({ data: query }),
  )
  const clearSearch = () => setSearchQuery("")

  return (
    <>
      {/* Over the page, so it's seen wherever the tap was and moves nothing.
          Appears with a delay: on a fast connection it would only flicker */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center"
      >
        {isOpening && (
          <span className="flex items-center gap-2 rounded-full border bg-floating px-4 py-2 text-sm shadow-lg animate-in fade-in delay-200 fill-mode-backwards">
            <Loader2Icon className="w-4 h-4 animate-spin" />
            Ort wird geöffnet
          </span>
        )}
      </div>

      {/* Search input */}
      {searchable && (
        <div className="relative mb-3">
          <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Ort suchen …"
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
      )}

      {/* Search results */}
      {searchQuery && (
        <div className="mb-6">
          {search.kind !== "found" ? (
            <SearchStatus search={search} />
          ) : search.results.length > 0 ? (
            <div className="space-y-2">
              {search.results.map((location) => (
                <button
                  type="button"
                  key={location.id}
                  className="w-full border rounded-lg p-3 flex items-center gap-3 hover:bg-muted transition-colors text-left"
                  onClick={() => {
                    clearSearch()
                    onLocationClick(location)
                  }}
                >
                  <Thumb
                    folder="locations"
                    imagePath={location.imagePath}
                    size="md"
                  />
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
              <h2 className="text-lg font-semibold">
                {atRoot ? "Alle Orte" : "Unterorte"}
                {!atRoot && locations.length > 0 && (
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {locations.length}
                  </span>
                )}
              </h2>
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
                <LocationTile
                  key={location.id}
                  location={location}
                  number={markerNumbers?.get(location.id)}
                  onClick={() => onLocationClick(location)}
                  onShowOnPhoto={
                    onShowOnPhoto && (() => onShowOnPhoto(location))
                  }
                />
              ))}
            </div>
          )}

          {/* Empty state */}
          {locations.length === 0 && !onStartCreate && atRoot && (
            <div className="text-center py-8 text-muted-foreground">
              <MapPinIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>Noch keine Orte</p>
            </div>
          )}

          {renderFooter?.()}
        </>
      )}
    </>
  )
}

/** A sublocation, with its number and a way to its marker on the photo */
function LocationTile({
  location,
  number,
  onClick,
  onShowOnPhoto,
}: {
  location: Location
  /** Its marker's number on the photo above, if it has one */
  number?: number
  onClick: () => void
  onShowOnPhoto?: () => void
}) {
  return (
    <div className="relative">
      <button
        type="button"
        className="flex w-full flex-col items-center gap-2 rounded-lg border p-2 transition-colors hover:bg-muted"
        onClick={onClick}
      >
        <Thumb folder="locations" imagePath={location.imagePath} size="tile" />
        <span className="text-center text-sm font-medium">{location.name}</span>
      </button>
      {number !== undefined && (
        <span className="pointer-events-none absolute top-1 left-1">
          <MarkerBadge number={number} />
        </span>
      )}
      {number !== undefined && onShowOnPhoto && (
        <button
          type="button"
          aria-label={`${location.name} auf dem Foto zeigen`}
          title="Auf dem Foto zeigen"
          className="absolute top-0 right-0 grid size-11 place-items-center"
          onClick={onShowOnPhoto}
        >
          <span className="grid size-8 place-items-center rounded-full border bg-card/90 shadow-sm hover:bg-muted">
            <MapPinIcon className="size-4" aria-hidden="true" />
          </span>
        </button>
      )}
    </div>
  )
}

/** Path to the current location's parent; the current one is the heading */
export function Breadcrumb({
  ancestors,
  onClick,
}: {
  ancestors: Location[]
  onClick: (index: number) => void // -1 = root
}) {
  const crumbs = [{ id: "start", name: "Alle Orte" }, ...ancestors]
  // One line that scrolls sideways, so a deep path doesn't push the place
  // down; it starts scrolled to its end, next to the place (UX-075)
  return (
    <nav
      aria-label="Pfad"
      className="-mx-3 -mt-2 mb-0 overflow-x-auto px-3 text-sm [scrollbar-width:none]"
      ref={(nav) => {
        if (nav) nav.scrollLeft = nav.scrollWidth
      }}
    >
      <ol className="flex items-center gap-x-1 whitespace-nowrap text-muted-foreground">
        {crumbs.map((crumb, i) => (
          <li key={crumb.id} className="flex shrink-0 items-center gap-1">
            {i > 0 && <span aria-hidden="true">›</span>}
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
      Neuer Ort
    </Button>
  )
}
