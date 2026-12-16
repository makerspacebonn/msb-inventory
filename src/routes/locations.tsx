import { CreateLocationForm } from "@components/location/CreateLocationForm"
import { CurrentLocationCard } from "@components/location/CurrentLocationCard"
import {
  LocationActionBar,
  LocationHeadingActions,
  LocationVisitorBar,
} from "@components/location/LocationActions"
import {
  Breadcrumb,
  LocationBrowser,
} from "@components/location/LocationBrowser"
import { LocationItems } from "@components/location/LocationItems"
import {
  collectMarkers,
  type ExistingMarker,
  MarkerStep,
} from "@components/location/LocationMarkers"
import { LocationPhotoMap } from "@components/location/LocationPhotoMap"
import { WayThere } from "@components/way/WayThere"
import type { Location } from "@server/app/types"
import { hasImage } from "@server/app/types"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useRef, useState } from "react"
import { cn } from "@/lib/utils"
import {
  deleteLocation as deleteLocationAction,
  fetchLocationView,
} from "@/src/actions/locationActions"
import { useAuth } from "@/src/context/AuthContext"
import { useCreateLocation } from "@/src/hooks/useCreateLocation"
import { locationSummary, whyNotDeletable } from "@/src/lib/locationSummary"
import { pageTitle } from "@/src/lib/pageTitle"
import { showError } from "@/src/lib/showError"

type LocationSearch = {
  id?: number
}

export const Route = createFileRoute("/locations")({
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): LocationSearch => {
    return {
      id: search.id ? Number(search.id) : undefined,
    }
  },
  loaderDeps: ({ search: { id } }) => ({ id }),
  loader: async ({ deps: { id } }) => {
    return await fetchLocationView({ data: id })
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData?.currentLocation
          ? pageTitle(`${loaderData.currentLocation.name} | Orte`)
          : pageTitle("Orte"),
      },
    ],
  }),
})

function RouteComponent() {
  const {
    baseUrl,
    unknown,
    contents,
    currentLocation,
    locationPath,
    childLocations,
    items,
  } = Route.useLoaderData()
  const navigate = useNavigate()
  const { isLoggedIn } = useAuth()

  const parentLocation =
    locationPath.length > 1 ? locationPath[locationPath.length - 2] : null
  const markers = collectMarkers(childLocations, items)
  // The marker whose name is shown; another place starts with none (UX-077)
  const [shown, setShown] = useState<{ at: number; key: string } | null>(null)
  const selected = shown && shown.at === currentLocation?.id ? shown.key : null
  const select = (key: string | null) =>
    setShown(key && currentLocation ? { at: currentLocation.id, key } : null)
  const photoRef = useRef<HTMLElement>(null)

  const goToLocation = (locationId: number | undefined) =>
    navigate({
      to: "/locations",
      search: locationId === undefined ? {} : { id: locationId },
    })

  const create = useCreateLocation(currentLocation, (location) =>
    goToLocation(location.id),
  )

  const handleDelete = async () => {
    if (!currentLocation) return false
    try {
      await deleteLocationAction({ data: currentLocation.id })
    } catch (error) {
      showError(error, "Der Ort konnte nicht gelöscht werden.")
      return false
    }
    await goToLocation(parentLocation?.id)
  }

  const handleBreadcrumbClick = (index: number) =>
    goToLocation(index === -1 ? undefined : locationPath[index]?.id)

  // View: Marker placement on parent location
  if (
    isLoggedIn &&
    create.state.step === "marker" &&
    currentLocation &&
    hasImage(currentLocation)
  ) {
    return (
      <MarkerStep
        location={currentLocation}
        markers={markers}
        description={`Klicke auf das Bild, um die Position von "${create.state.name}" in "${currentLocation.name}" zu markieren.`}
        onConfirm={create.save}
        onCancel={create.cancel}
      />
    )
  }

  // View: Create location form
  if (isLoggedIn && create.state.step === "form") {
    return (
      <CreateLocationForm
        locationPath={locationPath}
        name={create.state.name}
        onNameChange={create.setName}
        description={create.state.description}
        onDescriptionChange={create.setDescription}
        image={create.state.image}
        onImageChange={create.setImage}
        onSubmit={create.submitForm}
        onCancel={create.cancel}
      />
    )
  }

  const actions = currentLocation && {
    location: currentLocation,
    baseUrl,
    hasMarkers: markers.length > 0,
    deleteBlockedBecause: whyNotDeletable(childLocations.length, items.length),
    onStartCreate: create.start,
    onImageSaved: () => goToLocation(currentLocation.id),
    onDelete: handleDelete,
  }

  const photo = currentLocation && hasImage(currentLocation) && currentLocation
  const showOnPhoto = (location: Location) => {
    select(`l${location.id}`)
    photoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  // View: the location with its sublocations and items. At least as tall
  // as the screen and reaching into the layout's bottom padding, so the
  // action bar is at its bottom, as on the item page. On a computer the
  // photo sits left of the lists (UX-077)
  return (
    <div
      className={cn(
        "mx-auto -mb-4 flex min-h-[calc(100dvh-var(--app-bar-height)-1rem)] max-w-128 flex-col",
        photo && "md:max-w-5xl",
      )}
    >
      {/* Inside a place, its name is the heading (UX-075) */}
      {!currentLocation && <h1 className="text-2xl font-bold mb-3">Orte</h1>}
      {unknown && <UnknownLocation />}
      {currentLocation && (
        <CurrentLocationCard
          location={currentLocation}
          markers={markers}
          thumb={false}
          breadcrumb={
            locationPath.length > 0 && (
              <Breadcrumb
                ancestors={locationPath.slice(0, -1)}
                onClick={handleBreadcrumbClick}
              />
            )
          }
          headingLevel={1}
          summary={locationSummary(childLocations.length, items.length)}
          actions={
            isLoggedIn && actions && <LocationHeadingActions {...actions} />
          }
        />
      )}

      <div
        className={cn(
          photo && "md:grid md:grid-cols-2 md:items-start md:gap-6",
        )}
      >
        {photo && (
          <div className="mb-6 md:sticky md:top-[calc(var(--app-bar-height)+1rem)]">
            <LocationPhotoMap
              ref={photoRef}
              location={photo}
              markers={markers}
              selected={selected}
              onSelect={select}
            />
          </div>
        )}
        <div>
          <LocationBrowser
            contents={contents}
            markerNumbers={markerNumbers(markers)}
            onShowOnPhoto={photo ? showOnPhoto : undefined}
            searchable={!currentLocation}
            locations={childLocations}
            locationPath={locationPath}
            onLocationClick={(location: Location) => goToLocation(location.id)}
            onBreadcrumbClick={handleBreadcrumbClick}
            onStartCreate={isLoggedIn ? create.start : undefined}
            renderFooter={() =>
              currentLocation ? (
                <>
                  <LocationItems items={items} />
                  {childLocations.length === 0 && items.length === 0 && (
                    <p className="mb-8 text-muted-foreground">
                      Hier liegt noch nichts.
                    </p>
                  )}
                  {/* Below the contents: they matter more once here (UX-075) */}
                  {locationPath.length > 1 && (
                    <WayThere
                      way={locationPath.slice(0, -1)}
                      target={currentLocation}
                      title="Weg zu diesem Ort"
                    />
                  )}
                </>
              ) : null
            }
          />
        </div>
      </div>

      {actions && <div className="h-6 shrink-0" />}
      {actions &&
        (isLoggedIn ? (
          <LocationActionBar {...actions} />
        ) : (
          <LocationVisitorBar />
        ))}
    </div>
  )
}

/** An old label or link to a place that was deleted, or a mistyped one */
function UnknownLocation() {
  return (
    <div role="alert" className="mb-4 rounded-lg bg-warning-surface p-3">
      <p className="font-semibold">Diesen Ort gibt es nicht (mehr).</p>
      <p className="text-sm text-muted-foreground">
        Vielleicht wurde er gelöscht oder umbenannt. Such ihn unten oder schau
        bei allen Orten.
      </p>
    </div>
  )
}

/** The numbers of the marked sublocations, by id, for their tiles */
function markerNumbers(markers: ExistingMarker[]): Map<number, number> {
  return new Map(
    markers.flatMap(({ kind, id, number }) =>
      kind === "location" && number !== undefined ? [[id, number]] : [],
    ),
  )
}
