import type { MarkerPosition } from "@components/location/LocationMarkers"
import type {
  Location,
  LocationWithImage,
  ParentLocationMarker,
} from "@server/app/types"
import { hasImage } from "@server/app/types"
import { useState } from "react"
import { toast } from "sonner"
import { fetchLocationView } from "@/src/actions/locationActions"
import { useOpenLocation } from "@/src/hooks/useOpenLocation"
import { LOCATION_CYCLE_MESSAGE } from "@/src/lib/errors"

export type LocationView = Awaited<ReturnType<typeof fetchLocationView>>

// Where the location sits: its parent (null = top level) with the parent's
// path and the marker on the parent's image
export type Placement = {
  parentPath: Location[] // root → parent, empty at top level
  marker: ParentLocationMarker | null
}

export type MoveStep =
  | { step: "form" }
  | { step: "pick"; view: LocationView }
  // view = the parent candidate; back = where "Zurück" leads
  | { step: "marker"; view: LocationView; back: MoveStep }

const FORM: MoveStep = { step: "form" }

const toParentMarker = (
  marker: MarkerPosition | null,
): ParentLocationMarker | null =>
  marker ? { id: 1, x: marker.x, y: marker.y } : null

/** The parent candidate to mark the position on, if this step shows one */
export function markerTarget(
  step: MoveStep,
): { view: LocationView; target: LocationWithImage } | null {
  if (step.step !== "marker") return null
  const target = step.view.currentLocation
  return target && hasImage(target) ? { view: step.view, target } : null
}

/**
 * Moves the edited location to another parent, in steps: pick the parent
 * level by level, then mark the position if the parent has an image
 */
export function useMoveLocation(location: Location, locationPath: Location[]) {
  const [placement, setPlacement] = useState<Placement>({
    parentPath: locationPath.slice(0, -1),
    marker: location.parentLocationMarker ?? null,
  })
  const [step, setStep] = useState<MoveStep>(FORM)
  const { opening, open, cancel } = useOpenLocation()

  const parent = placement.parentPath.at(-1) ?? null

  // Loads a location level for the picker. Refuses levels inside the
  // edited location: it can't be moved into itself or its sublocations.
  const loadView = async (locationId: number | undefined) => {
    const view = await fetchLocationView({ data: locationId })
    if (view.locationPath.some((l) => l.id === location.id)) {
      toast.error(LOCATION_CYCLE_MESSAGE)
      return null
    }
    return view
  }

  const openPicker = (locationId: number | undefined) =>
    open(
      locationId,
      () => loadView(locationId),
      (view) => view && setStep({ step: "pick", view }),
    )

  // The parent candidate was chosen: mark the position if it has an image
  const chooseParent = (view: LocationView, back: MoveStep) => {
    if (view.currentLocation?.imagePath) {
      setStep({ step: "marker", view, back })
    } else {
      setPlacement({ parentPath: view.locationPath, marker: null })
      setStep(FORM)
    }
  }

  const changeMarker = () =>
    open(
      parent?.id,
      () => loadView(parent?.id),
      (view) => view && chooseParent(view, FORM),
    )

  const confirmMarker = (view: LocationView, marker: MarkerPosition | null) => {
    setPlacement({
      parentPath: view.locationPath,
      marker: toParentMarker(marker),
    })
    setStep(FORM)
  }

  const cancelMarker = () => {
    if (step.step === "marker") setStep(step.back)
  }

  const cancelPick = () => {
    cancel()
    setStep(FORM)
  }

  return {
    step,
    placement,
    parent,
    isOpening: opening !== null,
    openPicker,
    chooseParent,
    changeMarker,
    confirmMarker,
    cancelMarker,
    cancelPick,
  }
}
