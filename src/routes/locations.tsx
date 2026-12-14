import { CreateLocationForm } from "@components/location/CreateLocationForm"
import { CurrentLocationCard } from "@components/location/CurrentLocationCard"
import {
  LocationBrowser,
  NewLocationButton,
} from "@components/location/LocationBrowser"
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
          ? pageTitle(`${loaderData.currentLocation.name} | Locations`)
          : pageTitle("Locations"),
      },
    ],
  }),
})

function RouteComponent() {
  const { baseUrl, currentLocation, locationPath, childLocations, items } =
    Route.useLoaderData()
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
      showError(error, "Die Location konnte nicht gelöscht werden.")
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
      <h1 className="text-2xl font-bold mb-3">Locations</h1>

      <LocationBrowser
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
            >
              {/* Same place as in the item's location picker */}
              {isLoggedIn && (
                <NewLocationButton onClick={create.start} className="w-full" />
              )}
              {locationPath.length > 1 && (
                <WayThere
                  way={locationPath.slice(0, -1)}
                  target={currentLocation}
                  title="Weg zu diesem Ort"
                />
              )}
            </CurrentLocationCard>
          ) : null
        }
        renderFooter={() =>
          currentLocation ? (
            <>
              <LocationItems items={items} />
              <QrCode {...locationLabel(currentLocation, baseUrl)} />
            </>
          ) : null
        }
      />
    </div>
  )
}
