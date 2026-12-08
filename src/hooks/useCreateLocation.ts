import type { MarkerPosition } from "@components/location/LocationMarkers"
import type { Location } from "@server/app/types"
import { useState } from "react"
import { createLocation } from "@/src/actions/locationActions"
import { isAppError } from "@/src/lib/errors"
import { showError } from "@/src/lib/showError"

type CreateStep =
  | { step: "idle" }
  | { step: "form"; name: string; description: string; image: string }
  | { step: "marker"; name: string; description: string; image: string }

/**
 * Create-sublocation flow shared by all location views:
 * form (name, description, image) → marker on the parent image (only if it has one) → save
 *
 * onCreated receives the new location, e.g. to navigate into it.
 */
export function useCreateLocation(
  parentLocation: Location | null,
  onCreated: (location: Location) => void | Promise<void>,
) {
  const [state, setState] = useState<CreateStep>({ step: "idle" })

  const start = () =>
    setState({ step: "form", name: "", description: "", image: "" })
  const cancel = () => setState({ step: "idle" })

  const setName = (name: string) =>
    setState((s) => (s.step === "form" ? { ...s, name } : s))
  const setDescription = (description: string) =>
    setState((s) => (s.step === "form" ? { ...s, description } : s))
  const setImage = (image: string) =>
    setState((s) => (s.step === "form" ? { ...s, image } : s))

  const save = async (marker: MarkerPosition | null) => {
    if (state.step === "idle" || !state.name.trim()) return
    let result: Awaited<ReturnType<typeof createLocation>>
    try {
      result = await createLocation({
        data: {
          name: state.name,
          description: state.description,
          image: state.image || undefined,
          parentId: parentLocation?.id ?? null,
          parentLocationMarker: marker
            ? { id: 1, x: marker.x, y: marker.y }
            : null,
        },
      })
    } catch (error) {
      showError(error, "Die Location konnte nicht erstellt werden.")
      // What is too large can only be changed in the form
      if (isAppError(error, "TOO_LARGE")) setState({ ...state, step: "form" })
      return
    }
    if (result.success && result.location) {
      setState({ step: "idle" })
      await onCreated(result.location)
    }
  }

  // Form submit: go to the marker step if the parent has an image, else save
  const submitForm = () => {
    if (state.step !== "form" || !state.name.trim()) return
    if (parentLocation?.imagePath) {
      setState({ ...state, step: "marker" })
    } else {
      void save(null)
    }
  }

  return {
    state,
    start,
    cancel,
    setName,
    setDescription,
    setImage,
    submitForm,
    save,
  }
}
