import { CurrentLocationCard } from "@components/location/CurrentLocationCard"
import { LocationBrowser } from "@components/location/LocationBrowser"
import { collectMarkers } from "@components/location/LocationMarkers"
import { Button } from "@components/ui/button"
import { CheckIcon, ChevronLeftIcon } from "lucide-react"
import type { ReactNode } from "react"
import type { LocationView } from "./useMoveLocation"

/** Step: choose the new parent, level by level */
export function PickParentStep({
  view,
  edited,
  isOpening,
  onOpen,
  onChoose,
  onBack,
}: {
  view: LocationView
  /** The location being placed; no id while it is being created */
  edited: { id?: number; name: string }
  isOpening: boolean
  onOpen: (locationId: number | undefined) => void
  onChoose: () => void
  onBack: () => void
}) {
  return (
    <div className="max-w-128 mx-auto">
      <PickHeader name={edited.name} onBack={onBack} />
      <LocationBrowser
        // The edited location can't be its own parent
        locations={view.childLocations.filter((l) => l.id !== edited.id)}
        locationPath={view.locationPath}
        isOpening={isOpening}
        onLocationClick={(l) => onOpen(l.id)}
        onBreadcrumbClick={(index) =>
          onOpen(index === -1 ? undefined : view.locationPath[index]?.id)
        }
        renderHeader={(breadcrumb) => (
          <PlaceHere
            view={view}
            breadcrumb={breadcrumb}
            isOpening={isOpening}
            onChoose={onChoose}
          />
        )}
      />
    </div>
  )
}

/** One row: back, and which location is being moved */
function PickHeader({ name, onBack }: { name: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-2 mb-3">
      <Button
        variant="ghost"
        size="icon"
        onClick={onBack}
        aria-label="Zurück"
        className="flex-shrink-0"
      >
        <ChevronLeftIcon className="w-5 h-5" />
      </Button>
      <div className="min-w-0">
        <h1 className="text-lg font-semibold leading-tight">
          Neuen Ort wählen
        </h1>
        <p className="text-sm text-muted-foreground truncate">
          Wohin soll "{name}" verschoben werden?
        </p>
      </div>
    </div>
  )
}

/** The shown level with the button to put the location there */
function PlaceHere({
  view,
  breadcrumb,
  isOpening,
  onChoose,
}: {
  view: LocationView
  breadcrumb: ReactNode
  isOpening: boolean
  onChoose: () => void
}) {
  if (!view.currentLocation) {
    return (
      <Button
        className="w-full mb-4 disabled:delay-200"
        disabled={isOpening}
        onClick={onChoose}
      >
        <CheckIcon className="w-4 h-4 mr-1" />
        Auf oberster Ebene ablegen
      </Button>
    )
  }
  return (
    <CurrentLocationCard
      location={view.currentLocation}
      markers={collectMarkers(view.childLocations, view.items)}
      breadcrumb={breadcrumb}
    >
      <Button
        className="w-full disabled:delay-200"
        disabled={isOpening}
        onClick={onChoose}
      >
        <CheckIcon className="w-4 h-4 mr-1" />
        Hier ablegen
      </Button>
    </CurrentLocationCard>
  )
}
