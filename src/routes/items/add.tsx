import { CategoryCombobox } from "@components/form/CategoryCombobox"
import {
  ItemPicturesField,
  pictureSrc,
} from "@components/form/ItemPicturesField"
import { LinkSuggestions } from "@components/form/LinkSuggestions"
import { MaxLendingDaysField } from "@components/form/MaxLendingDaysField"
import { SuggestionButtons } from "@components/form/SuggestionButtons"
import { TagPicker } from "@components/form/TagPicker"
import { SimilarItemsDialog } from "@components/item/SimilarItemsDialog"
import {
  ItemLocationPicker,
  type LocationView,
} from "@components/location/ItemLocationPicker"
import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { createFormHook, createFormHookContexts } from "@tanstack/react-form"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { Loader2Icon, PlusIcon, SparklesIcon, TrashIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import z from "zod/v4"
import {
  FieldContent,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { describeImageFn } from "@/src/actions/aiActions"
import { fetchCategories } from "@/src/actions/categoryActions"
import {
  fetchItem,
  fetchSimilarItems,
  saveItem,
} from "@/src/actions/itemActions"
import { fetchLocationView } from "@/src/actions/locationActions"
import type { Item } from "@/src/app/types"
import { useOpenLocation } from "@/src/hooks/useOpenLocation"
import { requireLogin } from "@/src/lib/access"
import type { AiItemDescription } from "@/src/lib/aiItemPrompt"
import { isAppError } from "@/src/lib/errors"
import { picturePaths } from "@/src/lib/itemPictures"
import { type ItemFormData, itemSchema } from "@/src/lib/itemSchema"
import { DEFAULT_LENDING_DAYS } from "@/src/lib/lending"
import { toPhotoDescription } from "@/src/lib/photoMatch"
import { showError } from "@/src/lib/showError"
import { addTags, suggestionsFor } from "@/src/lib/tagInput"

type AiData = AiItemDescription

type SubmitMeta = {
  /** Create a new item without choosing a location */
  skipLocation?: boolean
  /** The chosen location of a new item */
  location?: Pick<ItemFormData, "locationId" | "parentLocationMarker">
  /** The user saw the similar items and creates the new item anyway */
  similarChecked?: boolean
}

const { fieldContext, formContext } = createFormHookContexts()

const searchSchema = z.object({
  itemId: z.coerce.number().optional(),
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
          ? `${loaderData.name} bearbeiten | MSB Inventar`
          : "Item hinzufügen | MSB Inventar",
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

const { useAppForm } = createFormHook({
  fieldComponents: {},
  formComponents: {},
  fieldContext,
  formContext,
})

type ItemLinks = NonNullable<ItemFormData["links"]>

/**
 * Changes one link in the latest list, as several fields can change at once
 * when the page starts
 */
const changeLink =
  (index: number, change: Partial<ItemLinks[number]>) =>
  (links: ItemFormData["links"]): ItemLinks =>
    (links ?? []).map((link, i) =>
      i === index ? { ...link, ...change } : link,
    )

function ItemForm({ existingItem }: { existingItem: Item | null }) {
  const navigate = useNavigate()
  const isEditing = !!existingItem
  const { aiAvailable } = Route.useRouteContext()

  const [categories, setCategories] = useState<string[]>([])
  const [aiData, setAiData] = useState<AiData | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [dismissedSuggestions, setDismissedSuggestions] = useState<Set<string>>(
    new Set(),
  )

  const [step, setStep] = useState<"form" | "location">("form")

  // "Is it one of those?" (UX-020): similar items, and how to go on when
  // none of them is it
  const [similar, setSimilar] = useState<{
    items: Item[]
    onDismiss: () => void
  } | null>(null)
  // Items already shown: the dialog opens again only for new ones
  const seenSimilar = useRef(new Set<number>())

  /**
   * Looks for similar items; shows them if any wasn't shown yet and returns
   * whether the dialog opened. A failed lookup never stops adding an item
   */
  const showSimilarItems = async (
    name: string,
    ai: AiData | null,
    onDismiss: () => void,
  ) => {
    let items: Item[]
    try {
      items = await fetchSimilarItems({
        data: {
          name: name.trim() || ai?.bezeichnung || "",
          description: ai ? toPhotoDescription(ai) : null,
        },
      })
    } catch {
      return false
    }
    if (!items.some((item) => !seenSimilar.current.has(item.id))) return false
    for (const item of items) seenSimilar.current.add(item.id)
    setSimilar({ items, onDismiss })
    return true
  }
  const [locationView, setLocationView] = useState<LocationView | null>(null)

  // Each step starts at the top; the form's buttons are at its bottom
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs on each change of step
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [step])

  const picking = useOpenLocation()
  const openLocation = (id: number | undefined) =>
    picking.open(id, () => fetchLocationView({ data: id }), setLocationView)

  const formRef = useRef<HTMLFormElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)
  const morestuffRef = useRef<HTMLTextAreaElement>(null)

  const resizeTextarea = useCallback((textarea: HTMLTextAreaElement | null) => {
    if (!textarea) return
    textarea.style.height = "auto"
    textarea.style.height = `${textarea.scrollHeight}px`
  }, [])

  // Fetch autocomplete suggestions on mount
  useEffect(() => {
    fetchCategories().then(setCategories)
  }, [])

  // Resize textareas on mount when editing (delay to allow form values to populate)
  useEffect(() => {
    if (existingItem) {
      const timer = setTimeout(() => {
        resizeTextarea(descriptionRef.current)
        resizeTextarea(morestuffRef.current)
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [existingItem, resizeTextarea])

  const handleAiAnalysis = async () => {
    setAiLoading(true)
    setDismissedSuggestions(new Set())
    try {
      const pictures = form.getFieldValue("pictures") ?? []
      if (pictures.length === 0) {
        toast.error("Kein Bild vorhanden")
        return
      }

      const result = await describeImageFn({ data: { pictures } })
      const ai = Array.isArray(result) ? result[0] : result
      setAiData(ai)
      toast.success("KI-Analyse abgeschlossen")
      if (!isEditing) {
        await showSimilarItems(form.getFieldValue("name"), ai, () =>
          setSimilar(null),
        )
      }
    } catch (error) {
      showError(error, "Fehler bei der KI-Analyse")
    } finally {
      setAiLoading(false)
    }
  }

  const dismissSuggestion = (key: string) => {
    setDismissedSuggestions((prev) => new Set([...prev, key]))
  }

  /**
   * The AI's suggestion for one field, until it is used or dismissed;
   * `label` is what is shown, if not the value itself
   */
  const suggestion = (
    key: string,
    value: string | null | undefined,
    use: (value: string) => void,
    label = value,
  ) =>
    value && label && !dismissedSuggestions.has(key) ? (
      <InlineSuggestion
        value={label}
        onUse={() => {
          use(value)
          dismissSuggestion(key)
        }}
        onDismiss={() => dismissSuggestion(key)}
      />
    ) : null

  // The AI picks from the list, or proposes a new category if nothing fits
  const aiCategory = aiData?.kategorie_neu || aiData?.kategorie

  const form = useAppForm({
    defaultValues: {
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
      links: existingItem?.links ?? [],
      morestuff: existingItem?.morestuff ?? undefined,
    } as ItemFormData,
    validators: {
      onSubmit: itemSchema,
    },
    // The buttons are at the bottom of a long form: go to what to correct
    onSubmitInvalid: () => {
      requestAnimationFrame(() => {
        if (formRef.current) focusFirstError(formRef.current)
      })
    },
    // A new item goes on to choosing its location first, unless skipped;
    // the location is then saved together with the item
    onSubmitMeta: {} as SubmitMeta,
    onSubmit: async ({ value, meta }) => {
      if (
        !isEditing &&
        !meta.similarChecked &&
        !meta.location &&
        (await showSimilarItems(value.name, aiData, () => {
          setSimilar(null)
          form.handleSubmit({ ...meta, similarChecked: true })
        }))
      ) {
        return
      }
      if (!isEditing && !meta.skipLocation && !meta.location) {
        setStep("location")
        // Where the user was, if they went back to the form in between
        void openLocation(locationView?.currentLocation?.id)
        return
      }
      const parsedInput = itemSchema.parse({ ...value, ...meta.location })

      let result: Awaited<ReturnType<typeof saveItem>>
      try {
        result = await saveItem({ data: parsedInput })
      } catch (error) {
        // E.g. the session ran out while editing; the form keeps its values
        showError(error, "Das Item konnte nicht gespeichert werden.")
        // What is too large can only be changed in the form
        if (isAppError(error, "TOO_LARGE")) setStep("form")
        return
      }
      if (result?.success) {
        if (result.item) {
          await navigate({
            to: "/i/$itemId",
            params: {
              itemId: result.item?.id.toString(),
            },
          })
          toast.success(isEditing ? "Item aktualisiert" : "Item erstellt")
        } else {
          form.reset()
          toast.success(isEditing ? "Item aktualisiert" : "Item erstellt")
        }
      } else if (result?.error) {
        toast.error(
          `Fehler beim ${isEditing ? "aktualisieren" : "erstellen"} des Items: ${result.error}`,
        )
      }
    },
  })

  const firstPicture = (form.getFieldValue("pictures") ?? [])[0]
  const picker = step === "location" && (
    <div className="mb-6">
      {locationView ? (
        <ItemLocationPicker
          view={locationView}
          item={{
            name: form.getFieldValue("name"),
            imageSrc: firstPicture && pictureSrc(firstPicture, "s"),
          }}
          isOpening={picking.opening !== null}
          onNavigate={openLocation}
          onChoose={(location, marker) =>
            form.handleSubmit({
              location: {
                locationId: location.id,
                parentLocationMarker: marker
                  ? { id: 1, x: marker.x, y: marker.y }
                  : null,
              },
            })
          }
          onCancel={() => {
            picking.cancel()
            setStep("form")
          }}
          footer={
            <Button
              variant="outline"
              className="mt-4 w-full"
              onClick={() => form.handleSubmit({ skipLocation: true })}
            >
              Ohne Ort speichern
            </Button>
          }
        />
      ) : (
        <Loader2Icon
          className="mx-auto w-6 h-6 animate-spin"
          aria-label="Orte werden geladen"
        />
      )}
    </div>
  )

  return (
    <>
      <SimilarItemsDialog
        items={similar?.items ?? null}
        onDismiss={() => similar?.onDismiss()}
        onClose={() => setSimilar(null)}
      />
      {picker}
      <form
        ref={formRef}
        className={step === "location" ? "hidden" : undefined}
        onSubmit={(e) => {
          e.preventDefault()
          form.handleSubmit()
        }}
      >
        <FieldGroup>
          <form.Field name="pictures">
            {(field) => (
              <>
                <ItemPicturesField
                  value={field.state.value ?? []}
                  onChange={(pictures) => {
                    field.handleChange(pictures)
                    setAiData(null)
                  }}
                />
                {!field.state.meta.isValid && (
                  <FieldError
                    id={errorId(field.name)}
                    errors={field.state.meta.errors}
                  />
                )}
                {aiAvailable && (field.state.value ?? []).length > 0 && (
                  <div className="flex justify-center">
                    <Button
                      type="button"
                      onClick={handleAiAnalysis}
                      disabled={aiLoading}
                    >
                      {aiLoading ? (
                        <>
                          <Loader2Icon className="w-4 h-4 mr-2 animate-spin" />
                          Analysiere...
                        </>
                      ) : (
                        <>
                          <SparklesIcon className="w-4 h-4 mr-2" />
                          KI-Analyse starten
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </>
            )}
          </form.Field>

          <form.Field name="name">
            {(field) => (
              <>
                <FieldContent>
                  <FieldLabel htmlFor={field.name}>Name</FieldLabel>
                  <Input
                    id={field.name}
                    {...errorProps(field)}
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                  {!field.state.meta.isValid && (
                    <FieldError
                      id={errorId(field.name)}
                      errors={field.state.meta.errors}
                    />
                  )}
                  {suggestion("name", aiData?.bezeichnung, field.handleChange)}
                </FieldContent>
              </>
            )}
          </form.Field>
          <form.Field name="description">
            {(field) => (
              <>
                <FieldContent>
                  <FieldLabel htmlFor={field.name}>Beschreibung</FieldLabel>
                  <Textarea
                    ref={descriptionRef}
                    id={field.name}
                    {...errorProps(field)}
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => {
                      field.handleChange(e.target.value)
                      resizeTextarea(e.target)
                    }}
                    className="resize-none overflow-hidden"
                  />
                  {!field.state.meta.isValid && (
                    <FieldError
                      id={errorId(field.name)}
                      errors={field.state.meta.errors}
                    />
                  )}
                  {suggestion("description", aiData?.beschreibung_kurz, (v) => {
                    field.handleChange(v)
                    setTimeout(() => resizeTextarea(descriptionRef.current), 0)
                  })}
                </FieldContent>
              </>
            )}
          </form.Field>

          <form.Field name="tags">
            {(field) => (
              <FieldContent>
                <FieldLabel htmlFor={field.name}>Tags</FieldLabel>
                <TagPicker
                  id={field.name}
                  tags={field.state.value ?? []}
                  onChange={(next) => field.handleChange(next)}
                />
                {!field.state.meta.isValid && (
                  <FieldError
                    id={errorId(field.name)}
                    errors={field.state.meta.errors}
                  />
                )}
                {(() => {
                  // Only the AI's tags the item doesn't have yet; accepting
                  // them adds to the tags entered so far instead of replacing
                  const current = field.state.value ?? []
                  const newTags = suggestionsFor(
                    aiData?.schlagworte ?? [],
                    current,
                  )
                  return (
                    newTags.length > 0 &&
                    !dismissedSuggestions.has("tags") && (
                      <InlineTagsSuggestion
                        tags={newTags}
                        onUse={() => {
                          field.handleChange(addTags(current, newTags))
                          dismissSuggestion("tags")
                        }}
                        onDismiss={() => dismissSuggestion("tags")}
                      />
                    )
                  )
                })()}
              </FieldContent>
            )}
          </form.Field>

          <form.Field name="manufacturer">
            {(field) => (
              <FieldContent>
                <FieldLabel htmlFor={field.name}>Hersteller</FieldLabel>
                <Input
                  id={field.name}
                  {...errorProps(field)}
                  name={field.name}
                  value={field.state.value ?? ""}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {!field.state.meta.isValid && (
                  <FieldError
                    id={errorId(field.name)}
                    errors={field.state.meta.errors}
                  />
                )}
                {suggestion(
                  "manufacturer",
                  aiData?.hersteller,
                  field.handleChange,
                )}
              </FieldContent>
            )}
          </form.Field>

          <form.Field name="model">
            {(field) => (
              <FieldContent>
                <FieldLabel htmlFor={field.name}>Modell</FieldLabel>
                <Input
                  id={field.name}
                  {...errorProps(field)}
                  name={field.name}
                  value={field.state.value ?? ""}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {!field.state.meta.isValid && (
                  <FieldError
                    id={errorId(field.name)}
                    errors={field.state.meta.errors}
                  />
                )}
                {suggestion("model", aiData?.modell, field.handleChange)}
              </FieldContent>
            )}
          </form.Field>

          <form.Field name="category">
            {(field) => (
              <FieldContent>
                <FieldLabel htmlFor={field.name}>Kategorie</FieldLabel>
                <CategoryCombobox
                  id={field.name}
                  {...errorProps(field)}
                  value={field.state.value ?? ""}
                  categories={categories}
                  onBlur={field.handleBlur}
                  onChange={field.handleChange}
                />
                {!field.state.meta.isValid && (
                  <FieldError
                    id={errorId(field.name)}
                    errors={field.state.meta.errors}
                  />
                )}
                {suggestion(
                  "category",
                  aiCategory,
                  field.handleChange,
                  aiData?.kategorie_neu
                    ? `Neue Kategorie: ${aiCategory}`
                    : aiCategory,
                )}
              </FieldContent>
            )}
          </form.Field>

          <form.Field name="consumable">
            {(field) => (
              <FieldContent>
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    name={field.name}
                    checked={field.state.value ?? false}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.checked)}
                    aria-describedby="consumable-hint"
                  />
                  Verbrauchsmaterial
                </label>
                <p
                  id="consumable-hint"
                  className="text-sm text-muted-foreground"
                >
                  Wird aufgebraucht, wie Kleber oder Schrauben. Dann kann man es
                  als leer melden.
                </p>
                {suggestion(
                  "consumable",
                  aiData?.verbrauchsmaterial && !field.state.value
                    ? "Verbrauchsmaterial"
                    : null,
                  () => field.handleChange(true),
                )}
              </FieldContent>
            )}
          </form.Field>

          {/* Lending rules (LEND-002) */}
          <form.Field name="lendable">
            {(lendable) => (
              <FieldContent>
                <label className="flex min-h-11 items-center gap-2">
                  <input
                    type="checkbox"
                    className="size-5 shrink-0"
                    name={lendable.name}
                    checked={lendable.state.value ?? true}
                    onBlur={lendable.handleBlur}
                    onChange={(e) => lendable.handleChange(e.target.checked)}
                  />
                  Kann ausgeliehen werden
                </label>
                {(lendable.state.value ?? true) && (
                  <form.Field name="maxLendingDays">
                    {(field) => (
                      <MaxLendingDaysField
                        name={field.name}
                        value={field.state.value}
                        onChange={field.handleChange}
                        onBlur={field.handleBlur}
                        errors={field.state.meta.errors}
                      />
                    )}
                  </form.Field>
                )}
              </FieldContent>
            )}
          </form.Field>

          <form.Field name="links">
            {(field) => (
              <FieldContent>
                <FieldLabel>Links</FieldLabel>
                <div className="space-y-2">
                  {(field.state.value ?? []).map((link, index) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: links have no stable id; keying by content would remount inputs on every keystroke
                    <div key={index} className="flex gap-2 items-start">
                      <div className="flex-1 grid gap-2 sm:grid-cols-3">
                        <Input
                          placeholder="Name"
                          value={link.name}
                          onChange={(e) =>
                            field.handleChange(
                              changeLink(index, { name: e.target.value }),
                            )
                          }
                        />
                        <Input
                          placeholder="URL"
                          value={link.url}
                          onChange={(e) =>
                            field.handleChange(
                              changeLink(index, { url: e.target.value }),
                            )
                          }
                        />
                        <Input
                          placeholder="Typ"
                          value={link.type}
                          onChange={(e) =>
                            field.handleChange(
                              changeLink(index, { type: e.target.value }),
                            )
                          }
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          const newLinks = (field.state.value ?? []).filter(
                            (_, i) => i !== index,
                          )
                          field.handleChange(newLinks)
                        }}
                      >
                        <TrashIcon className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      field.handleChange([
                        ...(field.state.value ?? []),
                        { name: "", url: "", type: "" },
                      ])
                    }}
                  >
                    <PlusIcon className="w-4 h-4 mr-1" />
                    Link hinzufügen
                  </Button>
                </div>
                {aiData?.bedienungsanleitungen &&
                  aiData.bedienungsanleitungen.length > 0 &&
                  !dismissedSuggestions.has("links") && (
                    <LinkSuggestions
                      urls={aiData.bedienungsanleitungen}
                      onUse={(urls) => {
                        field.handleChange([
                          ...(field.state.value ?? []),
                          ...urls.map((url) => ({
                            name: "Bedienungsanleitung",
                            url,
                            type: "manual",
                          })),
                        ])
                        dismissSuggestion("links")
                      }}
                      onDismiss={() => dismissSuggestion("links")}
                    />
                  )}
              </FieldContent>
            )}
          </form.Field>

          <form.Field name="morestuff">
            {(field) => (
              <FieldContent>
                <FieldLabel htmlFor={field.name}>Weitere Infos</FieldLabel>
                <Textarea
                  ref={morestuffRef}
                  id={field.name}
                  {...errorProps(field)}
                  name={field.name}
                  value={field.state.value ?? ""}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                    resizeTextarea(e.target)
                  }}
                  className="resize-none overflow-hidden"
                />
                {!field.state.meta.isValid && (
                  <FieldError
                    id={errorId(field.name)}
                    errors={field.state.meta.errors}
                  />
                )}
                {suggestion("morestuff", aiData?.zusatzinfos, (v) => {
                  field.handleChange(v)
                  setTimeout(() => resizeTextarea(morestuffRef.current), 0)
                })}
              </FieldContent>
            )}
          </form.Field>

          {isEditing ? (
            <Button>Speichern</Button>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button>Weiter zum Ort</Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => form.handleSubmit({ skipLocation: true })}
              >
                Ohne Ort erstellen
              </Button>
            </div>
          )}
        </FieldGroup>
      </form>
    </>
  )
}

function InlineSuggestion({
  value,
  onUse,
  onDismiss,
}: {
  value: string
  onUse: () => void
  onDismiss: () => void
}) {
  return (
    <fieldset
      aria-label={`KI-Vorschlag: ${value}`}
      className="mt-1.5 min-w-0 pl-3 border-l-2 border-brand"
    >
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-1">
        <SparklesIcon className="w-3 h-3 text-brand" />
        <span>KI-Vorschlag</span>
      </div>
      <p className="text-sm text-foreground/80 mb-2">{value}</p>
      <SuggestionButtons onUse={onUse} onDismiss={onDismiss} />
    </fieldset>
  )
}

function InlineTagsSuggestion({
  tags,
  onUse,
  onDismiss,
}: {
  tags: string[]
  onUse: () => void
  onDismiss: () => void
}) {
  return (
    <fieldset
      aria-label="KI-Vorschlag für Tags"
      className="mt-1.5 min-w-0 pl-3 border-l-2 border-brand"
    >
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-1">
        <SparklesIcon className="w-3 h-3 text-brand" />
        <span>KI-Vorschlag</span>
      </div>
      <div className="flex flex-wrap gap-1 mb-2">
        {tags.map((tag) => (
          <Badge key={tag} variant="secondary">
            {tag}
          </Badge>
        ))}
      </div>
      <SuggestionButtons onUse={onUse} onDismiss={onDismiss} />
    </fieldset>
  )
}

/** The id of a field's error message */
const errorId = (name: string) => `${name}-error`

/**
 * Marks a field as wrong and ties its message to it, so a screen reader
 * reads both together (UX-042)
 */
function errorProps(field: {
  name: string
  state: { meta: { isValid: boolean } }
}) {
  return field.state.meta.isValid
    ? {}
    : { "aria-invalid": true, "aria-describedby": errorId(field.name) }
}

/**
 * Moves focus to the first field with an error, so keyboard and screen
 * reader users land where to correct; a field without its own input (the
 * pictures, the tags) gets its first control focused
 */
function focusFirstError(form: HTMLFormElement) {
  const message = form.querySelector<HTMLElement>('[data-slot="field-error"]')
  if (!message) return
  const field =
    form.querySelector<HTMLElement>(`[aria-describedby~="${message.id}"]`) ??
    message.parentElement?.querySelector<HTMLElement>(
      "input, textarea, button, [tabindex]",
    )
  message.scrollIntoView({ block: "center" })
  field?.focus({ preventScroll: true })
}
