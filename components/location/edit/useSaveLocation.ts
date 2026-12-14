import type { ParentLocationMarker } from "@server/app/types"
import { useState } from "react"
import { toast } from "sonner"
import { updateLocation } from "@/src/actions/locationActions"
import { showError } from "@/src/lib/showError"

export type LocationChanges = {
  id: number
  name: string
  description: string
  parentId: number | null
  parentLocationMarker: ParentLocationMarker | null
}

/** Saves the edited location, then hands over to `onSaved` */
export function useSaveLocation(onSaved: () => Promise<unknown>) {
  const [isSaving, setIsSaving] = useState(false)

  const save = async (changes: LocationChanges) => {
    setIsSaving(true)
    try {
      await updateLocation({ data: changes })
    } catch (error) {
      showError(error, "Die Location konnte nicht gespeichert werden.")
      return
    } finally {
      setIsSaving(false)
    }
    toast.success("Location gespeichert")
    await onSaved()
  }

  return { isSaving, save }
}
