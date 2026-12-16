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
import type { StepHistory } from "@/src/hooks/useStepHistory"
import { LOCATION_CYCLE_MESSAGE } from "@/src/lib/errors"

export type LocationView = Awaited<ReturnType<typeof fetchLocationView>>

// Where the location sits: its parent (null = top level) with the parent's
// path and the marker on the parent's image
export type Placement = {
  parentPath: Location[] // root → parent, empty at top level
  marker: ParentLocationMarker | null
}

/** The steps of moving: pick the parent, then mark the position on it */
export type MoveStep =
  | { step: "pick"; view: LocationView }
  // view = the parent candidate
  | { step: "marker"; view: LocationView }

const toParentMarker = (
  marker: MarkerPosition | null,
): ParentLocationMarker | null =>
  marker ? { id: 1, x: marker.x, y: marker.y } : null

/** The parent candidate to mark the position on, if this step shows one */
export function markerTarget(
  step: { step: string; view?: LocationView } | null,
): { view: LocationView; target: LocationWithImage } | null {
  if (step?.step !== "marker" || !step.view) return null
  const target = step.view.currentLocation
  return target && hasImage(target) ? { view: step.view, target } : null
}

/**
 * Where a location goes (UX-080): pick the parent level by level, then mark
 * the position if the parent has an image. Each step is an entry in the
 * browser history. `editedId` is unset while creating a location
 */
export function useMoveLocation<S extends { step: string }>(
  editedId: number | undefined,
  initial: Placement,
  steps: StepHistory<S | MoveStep>,
) {
  const [placement, setPlacement] = useState<Placement>(initial)
  const { opening, open, cancel } = useOpenLocation()

  const parent = placement.parentPath.at(-1) ?? null

  // Loads a location level for the picker. Refuses levels inside the
  // edited location: it can't be moved into itself or its sublocations.
  const loadView = async (locationId: number | undefined) => {
    const view = await fetchLocationView({ data: locationId })
    if (view.locationPath.some((l) => l.id === editedId)) {
      toast.error(LOCATION_CYCLE_MESSAGE)
      return null
    }
    return view
  }

  const openPicker = (locationId: number | undefined) =>
    open(
      locationId,
      () => loadView(locationId),
      (view) => {
        if (!view) return
        // Another level in the picker is no new step
        if (steps.current?.step === "pick")
          steps.replace({ step: "pick", view })
        else steps.push({ step: "pick", view })
      },
    )

  // The parent candidate was chosen: mark the position if it has an image
  const chooseParent = (view: LocationView) => {
    if (view.currentLocation?.imagePath) {
      steps.push({ step: "marker", view })
    } else {
      setPlacement({ parentPath: view.locationPath, marker: null })
      steps.backToStart()
    }
  }

  const changeMarker = () =>
    open(
      parent?.id,
      () => loadView(parent?.id),
      (view) => view && steps.push({ step: "marker", view }),
    )

  const confirmMarker = (view: LocationView, marker: MarkerPosition | null) => {
    setPlacement({
      parentPath: view.locationPath,
      marker: toParentMarker(marker),
    })
    steps.backToStart()
  }

  const cancelPick = () => {
    cancel()
    steps.back()
  }

  return {
    placement,
    parent,
    isOpening: opening !== null,
    openPicker,
    chooseParent,
    changeMarker,
    confirmMarker,
    cancelPick,
  }
}
