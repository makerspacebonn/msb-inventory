import type { Item } from "@/src/app/types"
import type { ItemSuggestion } from "./aiItemPrompt"
import { isAppError } from "./errors"
import { linkKind } from "./itemLinks"
import { picturePaths } from "./itemPictures"
import { type ItemFormData, itemSchema } from "./itemSchema"
import { DEFAULT_LENDING_DAYS } from "./lending"
import { toPhotoDescription } from "./photoMatch"

/*
 * The steps of the add-item form (ARCH-018) that need neither the screen nor
 * the database: what the form starts with, what a submit does next, what is
 * saved, and what follows a save.
 */

/** What a submit of the item form carries besides the form's values */
export type SubmitMeta = {
  /** Create a new item without choosing a location */
  skipLocation?: boolean
  /** The chosen location of a new item */
  location?: Pick<ItemFormData, "locationId" | "parentLocationMarker">
  /** The user saw the similar items and creates the new item anyway */
  similarChecked?: boolean
  /** Put it in the place it is added from (UX-079), marked on its photo */
  inPlace?: boolean
}

/** What the form shows at first: the item's values, or those of a new item */
export function itemFormDefaults(existingItem: Item | null): ItemFormData {
  return {
    id: existingItem?.id,
    name: existingItem?.name ?? "",
    description: existingItem?.description ?? undefined,
    pictures: existingItem
      ? picturePaths(existingItem).map((path) => ({ path }))
      : [],
    tags: existingItem?.tags ?? [],
    manufacturer: existingItem?.manufacturer ?? undefined,
    model: existingItem?.model ?? undefined,
    category: existingItem?.category ?? undefined,
    consumable: existingItem?.consumable ?? false,
    lendable: existingItem?.lendable ?? true,
    // A week unless set otherwise; null only when chosen ("Ohne Grenze")
    maxLendingDays: existingItem
      ? existingItem.maxLendingDays
      : DEFAULT_LENDING_DAYS,
    // Older links were saved without a kind (UX-059)
    links: (existingItem?.links ?? []).map((link) => ({
      ...link,
      type: linkKind(link),
    })),
    properties: existingItem?.properties ?? [],
    morestuff: existingItem?.morestuff ?? undefined,
  }
}

/**
 * Which steps come before saving. A new item is first checked against
 * similar items ("Is it one of those?", UX-020), then goes on to choosing
 * its location, unless skipped; the location is saved together with the
 * item. An edited item is saved right away
 */
export function submitSteps(
  isEditing: boolean,
  meta: SubmitMeta,
): { checkSimilar: boolean; chooseLocation: boolean } {
  return {
    checkSimilar: !isEditing && !meta.similarChecked && !meta.location,
    chooseLocation: !isEditing && !meta.skipLocation && !meta.location,
  }
}

/** What is sent to save: the form's values with the chosen location */
export function saveInput(value: ItemFormData, meta: SubmitMeta) {
  return itemSchema.parse({ ...value, ...meta.location })
}

/** The location chosen in the picker, with the item's marker on its photo */
export function chosenLocation(
  locationId: number,
  marker: { x: number; y: number } | null,
): NonNullable<SubmitMeta["location"]> {
  return {
    locationId,
    parentLocationMarker: marker ? { id: 1, x: marker.x, y: marker.y } : null,
  }
}

/**
 * Where a failed save leaves the user: what is too large can only be
 * changed in the form; otherwise they stay where they are (null)
 */
export function stepAfterSaveError(error: unknown): "form" | null {
  return isAppError(error, "TOO_LARGE") ? "form" : null
}

/** The message after saving */
export function savedMessage(isEditing: boolean) {
  return isEditing ? "Item aktualisiert" : "Item erstellt"
}

/** What similar items are looked up by: the name entered, else the AI's */
export function similarItemsQuery(name: string, ai: ItemSuggestion | null) {
  return {
    name: name.trim() || ai?.bezeichnung || "",
    description: ai ? toPhotoDescription(ai) : null,
  }
}

/** Whether any of the similar items wasn't shown yet */
export function hasUnseenItems(
  items: readonly { id: number }[],
  seen: ReadonlySet<number>,
) {
  return items.some((item) => !seen.has(item.id))
}

/**
 * The AI's category: one from the list, or a new one if nothing fits; the
 * label says when it is new
 */
export function categorySuggestion(ai: ItemSuggestion | null) {
  const value = ai?.kategorie_neu || ai?.kategorie
  return {
    value,
    label: ai?.kategorie_neu ? `Neue Kategorie: ${value}` : value,
  }
}

/** Suggests "Verbrauchsmaterial" only when the AI says so and it isn't set */
export function consumableSuggestion(
  ai: ItemSuggestion | null,
  isConsumable: boolean | undefined,
) {
  return ai?.verbrauchsmaterial && !isConsumable ? "Verbrauchsmaterial" : null
}
