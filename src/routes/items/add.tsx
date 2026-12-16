import { focusFirstError } from "@components/form/fieldErrors"
import { ItemLinkFields } from "@components/form/ItemLinkFields"
import { pictureSrc } from "@components/form/ItemPicturesField"
import { ItemPropertyFields } from "@components/form/ItemPropertyFields"
import { useItemForm } from "@components/form/itemForm"
import { ItemCategoryField } from "@components/item/add/ItemCategoryField"
import { ItemFormButtons } from "@components/item/add/ItemFormButtons"
import { ItemLocationStep } from "@components/item/add/ItemLocationStep"
import { ItemPhotosField } from "@components/item/add/ItemPhotosField"
import { ItemTagsField } from "@components/item/add/ItemTagsField"
import {
  ItemMakerFields,
  ItemMoreInfoField,
  ItemNameFields,
} from "@components/item/add/ItemTextFields"
import { ItemUseFields } from "@components/item/add/ItemUseFields"
import { SimilarItemsDialog } from "@components/item/SimilarItemsDialog"
import type { LocationView } from "@components/location/ItemLocationPicker"
import {
  collectMarkers,
  MarkerStep,
} from "@components/location/LocationMarkers"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import z from "zod/v4"
import { FieldGroup } from "@/components/ui/field"
import { fetchItem, saveItem } from "@/src/actions/itemActions"
import { fetchLocationView } from "@/src/actions/locationActions"
import { hasImage, type Item } from "@/src/app/types"
import { useAiSuggestions } from "@/src/hooks/useAiSuggestions"
import { useItemFormChoices } from "@/src/hooks/useItemFormChoices"
import { useOpenLocation } from "@/src/hooks/useOpenLocation"
import { usePhotoAnalysis } from "@/src/hooks/usePhotoAnalysis"
import { useSimilarItems } from "@/src/hooks/useSimilarItems"
import { requireLogin } from "@/src/lib/access"
import type { ItemSuggestion } from "@/src/lib/aiItemPrompt"
import { closeKeyboard } from "@/src/lib/closeKeyboard"
import { itemSchema } from "@/src/lib/itemSchema"
import {
  chosenLocation,
  itemFormDefaults,
  type SubmitMeta,
  savedMessage,
  saveInput,
  stepAfterSaveError,
  submitSteps,
} from "@/src/lib/itemSubmit"
import { pageTitle } from "@/src/lib/pageTitle"
import { showError } from "@/src/lib/showError"

const searchSchema = z.object({
  itemId: z.coerce.number().optional(),
  // Search of the item list to return to after saving, else the item's page
  list: z.string().optional(),
  // Or the shopping list, after adding where it is bought (STOCK-002)
  from: z.literal("shopping-list").optional(),
  // A new item for the place one is at: its location step starts there,
  // and saving goes back to it (UX-079)
  in: z.coerce.number().int().positive().optional(),
})

export const Route = createFileRoute("/items/add")({
  component: RouteComponent,
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => requireLogin(context),
  loaderDeps: ({ search }) => ({ itemId: search.itemId }),
  loader: async ({ deps }) => {
    if (deps.itemId) {
      return fetchItem({ data: deps.itemId })
    }
    return null
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? pageTitle(`${loaderData.name} bearbeiten`)
          : pageTitle("Item hinzufügen"),
      },
    ],
  }),
})

function RouteComponent() {
  const existingItem = Route.useLoaderData()

  return (
    <div className="container mx-auto px-4 my-6">
      <ItemForm existingItem={existingItem ?? null} />
    </div>
  )
}

/**
 * The item form, in steps: the fields (with the AI's suggestions), then for
 * a new item the similar items and choosing its location, then saving
 */
function ItemForm({ existingItem }: { existingItem: Item | null }) {
  const navigate = useNavigate()
  const isEditing = !!existingItem
  const { aiAvailable } = Route.useRouteContext()
  const { list, from, in: placeId } = Route.useSearch()

  const { categories, propertyUsage } = useItemFormChoices()
  const suggestions = useAiSuggestions()
  const similar = useSimilarItems()

  const [step, setStep] = useState<"form" | "location" | "mark">("form")
  // Each step starts at the top; the form's buttons are at its bottom
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on each change of step
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [step])

  const [locationView, setLocationView] = useState<LocationView | null>(null)
  const picking = useOpenLocation()
  const openLocation = (id: number | undefined) =>
    picking.open(id, () => fetchLocationView({ data: id }), setLocationView)

  // Added from a place (UX-079): it goes there unless another is chosen
  const place = placeFrom(locationView, isEditing ? undefined : placeId)
  // biome-ignore lint/correctness/useExhaustiveDependencies: loads once per place
  useEffect(() => {
    if (placeId && !isEditing) void openLocation(placeId)
  }, [placeId])

  const formRef = useRef<HTMLFormElement>(null)

  /** Shows a suggestion at the fields, and similar items for a new item */
  const offerSuggestion = async (ai: ItemSuggestion, message: string) => {
    suggestions.set(ai)
    toast.success(message)
    if (!isEditing) await similar.show(form.getFieldValue("name"), ai)
  }

  const photoAnalysis = usePhotoAnalysis({
    onStart: suggestions.resetDismissed,
    onResult: (ai) => offerSuggestion(ai, "KI-Analyse abgeschlossen"),
  })

  const showBarcodeSuggestion = async (suggestion: ItemSuggestion) => {
    suggestions.resetDismissed()
    await offerSuggestion(
      suggestion,
      "Produkt gefunden: Vorschläge stehen an den Feldern",
    )
  }

  const save = async (input: ReturnType<typeof saveInput>) => {
    let saved: Awaited<ReturnType<typeof saveItem>>
    try {
      saved = await saveItem({ data: input })
    } catch (error) {
      // E.g. the session ran out while editing; the form keeps its values
      showError(error, "Das Item konnte nicht gespeichert werden.")
      const next = stepAfterSaveError(error)
      if (next) setStep(next)
      return
    }
    if (list) await navigate({ to: "/items", search: { q: list } })
    else if (placeId)
      await navigate({ to: "/locations", search: { id: placeId } })
    else if (from) await navigate({ to: "/shopping-list" })
    else {
      await navigate({
        to: "/i/$itemId",
        params: { itemId: saved.id.toString() },
      })
    }
    toast.success(savedMessage(isEditing))
  }

  const form = useItemForm({
    defaultValues: itemFormDefaults(existingItem),
    validators: {
      onSubmit: itemSchema,
    },
    // The buttons are at the bottom of a long form: go to what to correct
    onSubmitInvalid: () => {
      requestAnimationFrame(() => {
        if (formRef.current) focusFirstError(formRef.current)
      })
    },
    onSubmitMeta: {} as SubmitMeta,
    onSubmit: async ({ value, meta }) => {
      // Before a dialog or the location step shows (iPhone Safari)
      await closeKeyboard()
      const steps = submitSteps(isEditing, meta)
      if (
        steps.checkSimilar &&
        (await similar.show(value.name, suggestions.data, () => {
          similar.close()
          form.handleSubmit({ ...meta, similarChecked: true })
        }))
      ) {
        return
      }
      if (steps.chooseLocation && meta.inPlace && place) {
        if (hasImage(place)) setStep("mark")
        else form.handleSubmit({ location: chosenLocation(place.id, null) })
        return
      }
      if (steps.chooseLocation) {
        setStep("location")
        // Where the user was, if they went back to the form in between
        void openLocation(locationView?.currentLocation?.id ?? placeId)
        return
      }
      await save(saveInput(value, meta))
    },
  })

  const firstPicture = (form.getFieldValue("pictures") ?? [])[0]

  return (
    <>
      <SimilarItemsDialog
        items={similar.similar?.items ?? null}
        onDismiss={() => similar.similar?.onDismiss()}
        onClose={similar.close}
      />
      {step === "mark" && place && hasImage(place) && locationView && (
        <MarkerStep
          location={place}
          markers={collectMarkers(
            locationView.childLocations,
            locationView.items,
          )}
          description={`Tippe auf das Bild, um zu markieren, wo „${form.getFieldValue("name")}“ in „${place.name}“ liegt.`}
          onConfirm={(marker) =>
            form.handleSubmit({ location: chosenLocation(place.id, marker) })
          }
          onCancel={() => setStep("form")}
        />
      )}
      {step === "location" && (
        <ItemLocationStep
          view={locationView}
          item={{
            name: form.getFieldValue("name"),
            imageSrc: firstPicture && pictureSrc(firstPicture, "s"),
          }}
          isOpening={picking.opening !== null}
          onNavigate={openLocation}
          onChoose={(location, marker) =>
            form.handleSubmit({ location: chosenLocation(location.id, marker) })
          }
          onCancel={() => {
            picking.cancel()
            setStep("form")
          }}
          onSaveWithoutLocation={() =>
            form.handleSubmit({ skipLocation: true })
          }
        />
      )}
      <form
        ref={formRef}
        className={step === "form" ? undefined : "hidden"}
        onSubmit={(e) => {
          e.preventDefault()
          form.handleSubmit(place ? { inPlace: true } : {})
        }}
      >
        <FieldGroup>
          <ItemPhotosField
            form={form}
            aiAvailable={aiAvailable}
            analysing={photoAnalysis.analysing}
            onAnalyse={() =>
              photoAnalysis.analyse(form.getFieldValue("pictures") ?? [])
            }
            onBarcodeFound={showBarcodeSuggestion}
            onPicturesChanged={() => suggestions.set(null)}
          />
          <ItemNameFields
            form={form}
            suggestions={suggestions}
            existingItem={existingItem}
          />
          <ItemTagsField form={form} suggestions={suggestions} />
          <ItemMakerFields form={form} suggestions={suggestions} />
          <ItemPropertyFields
            form={form}
            suggested={
              suggestions.isDismissed("properties")
                ? undefined
                : suggestions.data?.eigenschaften
            }
            knownNames={suggestions.data?.knownPropertyNames ?? []}
            usage={propertyUsage}
            onSuggestionDone={() => suggestions.dismiss("properties")}
          />
          <ItemCategoryField
            form={form}
            categories={categories}
            suggestions={suggestions}
          />
          <ItemUseFields form={form} suggestions={suggestions} />
          <ItemLinkFields
            form={form}
            suggested={
              suggestions.isDismissed("links")
                ? undefined
                : suggestions.data?.links
            }
            onSuggestionDone={() => suggestions.dismiss("links")}
          />
          <ItemMoreInfoField
            form={form}
            suggestions={suggestions}
            existingItem={existingItem}
          />
          <ItemFormButtons
            isEditing={isEditing}
            placeName={place?.name}
            onChooseOtherPlace={() => form.handleSubmit()}
            onCreateWithoutLocation={() =>
              form.handleSubmit({ skipLocation: true })
            }
          />
        </FieldGroup>
      </form>
    </>
  )
}

/** The place an item is added from, once it is loaded */
function placeFrom(view: LocationView | null, placeId: number | undefined) {
  const current = view?.currentLocation
  return placeId !== undefined && current?.id === placeId ? current : null
}
