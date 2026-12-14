import { ConfirmDialog } from "@components/ConfirmDialog"
import { MyCropper } from "@components/form/MyCropper"
import {
  LabelSheetItemsButton,
  LabelSheetSubtreeButton,
  LabelSheetToggle,
} from "@components/labels/LabelSheetButtons"
import { CreateLocationForm } from "@components/location/CreateLocationForm"
import { CurrentLocationCard } from "@components/location/CurrentLocationCard"
import {
  LocationBrowser,
  NewLocationButton,
} from "@components/location/LocationBrowser"
import {
  collectMarkers,
  MarkerStep,
} from "@components/location/LocationMarkers"
import { PrintLabelDialog } from "@components/PrintLabelDialog"
import { QrCode } from "@components/QrCode"
import { Thumb } from "@components/Thumb"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import { WayThere } from "@components/way/WayThere"
import type { Location } from "@server/app/types"
import { hasImage } from "@server/app/types"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import {
  ImagePlusIcon,
  PackageIcon,
  PencilIcon,
  PrinterIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"
import {
  deleteLocation as deleteLocationAction,
  fetchLocationView,
  updateLocation,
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
  const [newImage, setNewImage] = useState("")
  const [isDialogOpen, setIsDialogOpen] = useState(false)

  const parentLocation =
    locationPath.length > 1 ? locationPath[locationPath.length - 2] : null

  const canDelete =
    isLoggedIn &&
    currentLocation &&
    childLocations.length === 0 &&
    items.length === 0

  const markers = collectMarkers(childLocations, items)

  const goToLocation = (locationId: number | undefined) =>
    navigate({
      to: "/locations",
      search: locationId === undefined ? {} : { id: locationId },
    })

  const create = useCreateLocation(currentLocation, (location) =>
    goToLocation(location.id),
  )

  const handleSaveImage = async () => {
    if (!currentLocation || !newImage) return
    try {
      await updateLocation({
        data: { id: currentLocation.id, image: newImage },
      })
    } catch (error) {
      showError(error, "Das Bild konnte nicht gespeichert werden.")
      return
    }
    setNewImage("")
    setIsDialogOpen(false)
    await goToLocation(currentLocation.id)
  }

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
                  <>
                    <LabelSheetToggle
                      kind="location"
                      id={currentLocation.id}
                      name={currentLocation.name}
                    />
                    <LabelSheetSubtreeButton locationId={currentLocation.id} />
                    <LabelSheetItemsButton locationId={currentLocation.id} />
                    {/* Its own action, apart from the QR code (UX-060) */}
                    <PrintLabelDialog
                      label={locationLabel(currentLocation, baseUrl)}
                      trigger={
                        <Button
                          variant="outline"
                          size="sm"
                          aria-label="Etikett drucken"
                          title="Etikett drucken"
                        >
                          <PrinterIcon className="w-4 h-4" />
                        </Button>
                      }
                    />
                    <Button variant="outline" size="sm" asChild>
                      <Link
                        to="/locations/$locationId/edit"
                        params={{ locationId: currentLocation.id.toString() }}
                        aria-label="Location bearbeiten"
                      >
                        <PencilIcon className="w-4 h-4" />
                      </Link>
                    </Button>
                    {/* With markers on the image, they have to move with it */}
                    {currentLocation.imagePath && markers.length > 0 ? (
                      <Button variant="outline" size="sm" asChild>
                        <Link
                          to="/locations/$locationId/image"
                          params={{ locationId: currentLocation.id.toString() }}
                          aria-label="Bild ersetzen"
                        >
                          <ImagePlusIcon className="w-4 h-4" />
                        </Link>
                      </Button>
                    ) : (
                      <Dialog
                        open={isDialogOpen}
                        onOpenChange={setIsDialogOpen}
                      >
                        <DialogTrigger asChild>
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label="Bild hinzufügen"
                          >
                            <ImagePlusIcon className="w-4 h-4" />
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Bild hinzufügen</DialogTitle>
                            <DialogDescription>
                              Füge ein Bild zu "{currentLocation.name}" hinzu.
                            </DialogDescription>
                          </DialogHeader>
                          <div className="py-4">
                            <MyCropper
                              onChange={(image) => setNewImage(image)}
                            />
                          </div>
                          <DialogFooter>
                            <DialogClose asChild>
                              <Button variant="outline">Abbrechen</Button>
                            </DialogClose>
                            <Button
                              onClick={handleSaveImage}
                              disabled={!newImage}
                            >
                              Speichern
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    )}
                    {canDelete && (
                      <ConfirmDialog
                        title="Location löschen?"
                        description={`„${currentLocation.name}“ wird gelöscht. Im Änderungsprotokoll lässt sich das rückgängig machen.`}
                        confirmLabel="Löschen"
                        onConfirm={handleDelete}
                        trigger={
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label="Location löschen"
                          >
                            <Trash2Icon className="w-4 h-4 text-destructive" />
                          </Button>
                        }
                      />
                    )}
                  </>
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
              <h3 className="text-lg font-semibold mb-3">
                Items an diesem Ort ({items.length})
              </h3>
              {items.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {items.map((item) => (
                    <Link
                      key={item.id}
                      to="/i/$itemId"
                      params={{ itemId: item.id.toString() }}
                      className="border rounded-lg p-3 flex flex-col items-center gap-2 hover:bg-muted transition-colors"
                    >
                      <Thumb
                        folder="items"
                        imagePath={item.imagePath}
                        size="tile"
                      />
                      <span className="text-sm font-medium text-center">
                        {item.name}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <PackageIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>Keine Items an diesem Ort</p>
                </div>
              )}
              <QrCode {...locationLabel(currentLocation, baseUrl)} />
            </>
          ) : null
        }
      />
    </div>
  )
}
