import { CategoryCombobox } from "@components/form/CategoryCombobox"
import {
  errorProps,
  FieldMessage,
  focusFirstError,
} from "@components/form/fieldErrors"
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
import { FieldContent, FieldGroup, FieldLabel } from "@/components/ui/field"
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
import {
  completeWebAddress,
  LINK_KIND_LABEL,
  LINK_KINDS,
  type LinkKind,
  linkKind,
} from "@/src/lib/itemLinks"
import { picturePaths } from "@/src/lib/itemPictures"
import { type ItemFormData, itemSchema } from "@/src/lib/itemSchema"
import { DEFAULT_LENDING_DAYS } from "@/src/lib/lending"
import { pageTitle } from "@/src/lib/pageTitle"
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

const { useAppForm } = createFormHook({
  fieldComponents: {},
  formComponents: {},
  fieldContext,
  formContext,
})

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
      // Older links were saved without a kind (UX-059)
      links: (existingItem?.links ?? []).map((link) => ({
        ...link,
        type: linkKind(link),
      })),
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

      let saved: Awaited<ReturnType<typeof saveItem>>
      try {
        saved = await saveItem({ data: parsedInput })
      } catch (error) {
        // E.g. the session ran out while editing; the form keeps its values
        showError(error, "Das Item konnte nicht gespeichert werden.")
        // What is too large can only be changed in the form
        if (isAppError(error, "TOO_LARGE")) setStep("form")
        return
      }
      await navigate({
        to: "/i/$itemId",
        params: { itemId: saved.id.toString() },
      })
      toast.success(isEditing ? "Item aktualisiert" : "Item erstellt")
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
                <FieldMessage field={field} />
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
                  <FieldMessage field={field} />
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
                  <FieldMessage field={field} />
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
                <FieldMessage field={field} />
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
                <FieldMessage field={field} />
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
                <FieldMessage field={field} />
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
                <FieldMessage field={field} />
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

          <form.Field name="links" mode="array">
            {(field) => (
              <fieldset className="grid gap-3">
                <legend className="text-sm font-medium">Links</legend>
                <p className="text-sm text-muted-foreground">
                  Was beim Benutzen hilft: Anleitung, Herstellerseite,
                  Datenblatt, Video.
                </p>
                {(field.state.value ?? []).length > 0 && (
                  <ul className="grid gap-3">
                    {(field.state.value ?? []).map((link, index) => (
                      <li
                        // biome-ignore lint/suspicious/noArrayIndexKey: links have no stable id; keying by content would remount inputs on every keystroke
                        key={index}
                        className="grid gap-3 rounded-xl border bg-card p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium">Link {index + 1}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Link ${index + 1} entfernen`}
                            onClick={() => field.removeValue(index)}
                          >
                            <TrashIcon aria-hidden="true" />
                          </Button>
                        </div>
                        <form.Field name={`links[${index}].type`}>
                          {(sub) => (
                            <FieldContent>
                              <FieldLabel htmlFor={sub.name}>Art</FieldLabel>
                              <select
                                id={sub.name}
                                value={sub.state.value}
                                onChange={(e) =>
                                  sub.handleChange(e.target.value as LinkKind)
                                }
                                className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                              >
                                {LINK_KINDS.map((kind) => (
                                  <option key={kind} value={kind}>
                                    {LINK_KIND_LABEL[kind]}
                                  </option>
                                ))}
                              </select>
                            </FieldContent>
                          )}
                        </form.Field>
                        <form.Field name={`links[${index}].url`}>
                          {(sub) => (
                            <FieldContent>
                              <FieldLabel htmlFor={sub.name}>
                                Adresse
                              </FieldLabel>
                              <Input
                                id={sub.name}
                                {...errorProps(sub)}
                                type="url"
                                inputMode="url"
                                autoComplete="url"
                                placeholder="makita.de/…"
                                value={sub.state.value}
                                onBlur={() => {
                                  sub.handleChange(
                                    completeWebAddress(String(sub.state.value)),
                                  )
                                  sub.handleBlur()
                                }}
                                onChange={(e) =>
                                  sub.handleChange(e.target.value)
                                }
                              />
                              <FieldMessage field={sub} />
                            </FieldContent>
                          )}
                        </form.Field>
                        <form.Field name={`links[${index}].name`}>
                          {(sub) => (
                            <FieldContent>
                              <FieldLabel htmlFor={sub.name}>
                                Bezeichnung (freiwillig)
                              </FieldLabel>
                              <Input
                                id={sub.name}
                                {...errorProps(sub)}
                                placeholder={LINK_KIND_LABEL[linkKind(link)]}
                                value={sub.state.value}
                                onBlur={sub.handleBlur}
                                onChange={(e) =>
                                  sub.handleChange(e.target.value)
                                }
                              />
                              <FieldMessage field={sub} />
                            </FieldContent>
                          )}
                        </form.Field>
                      </li>
                    ))}
                  </ul>
                )}
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 justify-self-start"
                  onClick={() =>
                    field.pushValue({ name: "", url: "", type: "manual" })
                  }
                >
                  <PlusIcon aria-hidden="true" />
                  Link hinzufügen
                </Button>
                {aiData?.links &&
                  aiData.links.length > 0 &&
                  !dismissedSuggestions.has("links") && (
                    <LinkSuggestions
                      links={aiData.links}
                      onUse={(links) => {
                        for (const { art, url } of links) {
                          field.pushValue({ name: "", url, type: art })
                        }
                        dismissSuggestion("links")
                      }}
                      onDismiss={() => dismissSuggestion("links")}
                    />
                  )}
              </fieldset>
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
                <FieldMessage field={field} />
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
