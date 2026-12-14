import { EditLocationForm } from "@components/location/edit/EditLocationForm"
import { PickParentStep } from "@components/location/edit/PickParentStep"
import { PlaceMarkerStep } from "@components/location/edit/PlaceMarkerStep"
import {
  markerTarget,
  useMoveLocation,
} from "@components/location/edit/useMoveLocation"
import { useSaveLocation } from "@components/location/edit/useSaveLocation"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { fetchLocationView } from "@/src/actions/locationActions"
import { requireLogin } from "@/src/lib/access"
import { pageTitle } from "@/src/lib/pageTitle"

export const Route = createFileRoute("/locations_/$locationId/edit")({
  component: RouteComponent,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: async ({ params }) => {
    const view = await fetchLocationView({
      data: parseInt(params.locationId, 10),
    })
    if (!view.currentLocation) throw new Error("Location nicht gefunden")
    return { ...view, location: view.currentLocation }
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? pageTitle(`${loaderData.location.name} bearbeiten`)
          : pageTitle("Location bearbeiten"),
      },
    ],
  }),
})

function RouteComponent() {
  const { location, locationPath } = Route.useLoaderData()
  const navigate = useNavigate()

  const [name, setName] = useState(location.name)
  const [description, setDescription] = useState(location.description ?? "")
  const move = useMoveLocation(location, locationPath)
  const { step, placement, parent } = move

  const backToLocation = () =>
    navigate({ to: "/locations", search: { id: location.id } })
  const { isSaving, save } = useSaveLocation(backToLocation)

  const marking = markerTarget(step)
  if (marking) {
    const { view, target } = marking
    return (
      <PlaceMarkerStep
        view={view}
        target={target}
        editedId={location.id}
        name={name || location.name}
        initialPosition={target.id === parent?.id ? placement.marker : null}
        onConfirm={(marker) => move.confirmMarker(view, marker)}
        onCancel={move.cancelMarker}
      />
    )
  }

  if (step.step === "pick") {
    return (
      <PickParentStep
        view={step.view}
        edited={location}
        isOpening={move.isOpening}
        onOpen={move.openPicker}
        onChoose={() => move.chooseParent(step.view, step)}
        onBack={move.cancelPick}
      />
    )
  }

  return (
    <EditLocationForm
      name={name}
      onNameChange={setName}
      description={description}
      onDescriptionChange={setDescription}
      placement={placement}
      parent={parent}
      isSaving={isSaving}
      onMove={() => move.openPicker(parent?.id)}
      onChangeMarker={move.changeMarker}
      onSave={() =>
        save({
          id: location.id,
          name,
          description,
          parentId: parent?.id ?? null,
          parentLocationMarker: placement.marker,
        })
      }
      onCancel={backToLocation}
    />
  )
}
