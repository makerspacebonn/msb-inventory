import { toast } from "sonner"
import {
  fetchItemsInLocation,
  fetchLocationSubtree,
} from "@/src/actions/labelActions"
import type { useLabelSheet } from "@/src/context/LabelSheetContext"
import { showError } from "@/src/lib/showError"

// Collecting labels for a sheet, from a location's menu or the label page

/** Adds the items of a location and its sublocations, with feedback */
export async function addItemsInLocation(
  locationId: number,
  add: ReturnType<typeof useLabelSheet>["add"],
) {
  try {
    const items = await fetchItemsInLocation({ data: locationId })
    if (items.length === 0) {
      toast.info("An diesem Ort und darunter liegen keine Items")
      return
    }
    add(items.map(({ id, name }) => ({ kind: "item", id, name })))
    toast.success(`${items.length} Items auf dem Etikettenbogen`)
  } catch (error) {
    showError(error, "Die Items konnten nicht geladen werden.")
  }
}

/** Adds a location and all its sublocations, with feedback */
export async function addLocationSubtree(
  locationId: number,
  add: ReturnType<typeof useLabelSheet>["add"],
) {
  try {
    const locations = await fetchLocationSubtree({ data: locationId })
    add(locations.map(({ id, name }) => ({ kind: "location", id, name })))
    toast.success(`${locations.length} Orte auf dem Etikettenbogen`)
  } catch (error) {
    showError(error, "Die Unterorte konnten nicht geladen werden.")
  }
}
