import { CreateLocationForm } from "@components/location/CreateLocationForm"
import { CurrentLocationCard } from "@components/location/CurrentLocationCard"
import { LocationBrowser } from "@components/location/LocationBrowser"
import { LocationItems } from "@components/location/LocationItems"
import {
  collectMarkers,
  MarkerStep,
} from "@components/location/LocationMarkers"
import { LocationsToolbar } from "@components/location/LocationsToolbar"
import { QrCode } from "@components/QrCode"
import { WayThere } from "@components/way/WayThere"
import type { Location } from "@server/app/types"
import { hasImage } from "@server/app/types"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import {
  deleteLocation as deleteLocationAction,
  fetchLocationView,
} from "@/src/actions/locationActions"
import { useAuth } from "@/src/context/AuthContext"
import { useCreateLocation } from "@/src/hooks/useCreateLocation"
import { locationLabel } from "@/src/lib/labelContent"
import { locationSummary } from "@/src/lib/locationSummary"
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
    currentLocation,
    locationPath,
    childLocations,
    items,
  } = Route.useLoaderData()
  const navigate = useNavigate()
  const { isLoggedIn } = useAuth()

  const parentLocation =
    locationPath.length > 1 ? locationPath[locationPath.length - 2] : null
  const canDelete = childLocations.length === 0 && items.length === 0
  const markers = collectMarkers(childLocations, items)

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

  // View: the location with its sublocations and items
  return (
    <div className="max-w-128 mx-auto">
      {/* Inside a place, its name is the heading (UX-075) */}
      {!currentLocation && <h1 className="text-2xl font-bold mb-3">Orte</h1>}
      {unknown && <UnknownLocation />}

      <LocationBrowser
        searchable={!currentLocation}
        createNextToHeading
        locations={childLocations}
        locationPath={locationPath}
        onLocationClick={(location: Location) => goToLocation(location.id)}
        onBreadcrumbClick={handleBreadcrumbClick}
        onStartCreate={isLoggedIn ? create.start : undefined}
        renderHeader={(breadcrumb) =>
          currentLocation ? (
            <CurrentLocationCard
              location={currentLocation}
              markers={markers}
              breadcrumb={breadcrumb}
              headingLevel={1}
              summary={locationSummary(childLocations.length, items.length)}
              actions={
                isLoggedIn && (
                  <LocationsToolbar
                    location={currentLocation}
                    baseUrl={baseUrl}
                    hasMarkers={markers.length > 0}
                    canDelete={canDelete}
                    onImageSaved={() => goToLocation(currentLocation.id)}
                    onDelete={handleDelete}
                  />
                )
              }
            />
          ) : null
        }
        renderFooter={() =>
          currentLocation ? (
            <>
              <LocationItems items={items} />
              {/* Below the contents: they matter more once here (UX-075) */}
              {locationPath.length > 1 && (
                <WayThere
                  way={locationPath.slice(0, -1)}
                  target={currentLocation}
                  title="Weg zu diesem Ort"
                />
              )}
              <QrCode {...locationLabel(currentLocation, baseUrl)} />
            </>
          ) : null
        }
      />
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
