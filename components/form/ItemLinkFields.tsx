import { LinkSuggestions } from "@components/form/LinkSuggestions"
import { Button } from "@components/ui/button"
import { PlusIcon, TrashIcon } from "lucide-react"
import { FieldContent, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { AiItemDescription } from "@/src/lib/aiItemPrompt"
import {
  completeWebAddress,
  LINK_KIND_LABEL,
  LINK_KINDS,
  type LinkKind,
  linkKind,
} from "@/src/lib/itemLinks"
import { errorProps, FieldMessage } from "./fieldErrors"
import { itemFormShape, withItemForm } from "./itemForm"

/**
 * The links of the item form (UX-059): one card per link with its kind,
 * address and an optional name, plus the links the AI suggested
 */
export const ItemLinkFields = withItemForm({
  defaultValues: itemFormShape,
  props: {} as {
    /** The AI's links, until they are taken or dismissed */
    suggested?: AiItemDescription["links"]
    onSuggestionDone: () => void
  },
  render: function ItemLinkFields({ form, suggested, onSuggestionDone }) {
    return (
      <form.Field name="links" mode="array">
        {(field) => (
          <fieldset className="grid gap-3">
            <legend className="text-sm font-medium">Links</legend>
            <p className="text-sm text-muted-foreground">
              Was beim Benutzen hilft: Anleitung, Herstellerseite, Datenblatt,
              Video.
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
                          <FieldLabel htmlFor={sub.name}>Adresse</FieldLabel>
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
                            onChange={(e) => sub.handleChange(e.target.value)}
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
                            onChange={(e) => sub.handleChange(e.target.value)}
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
            {suggested && suggested.length > 0 && (
              <LinkSuggestions
                links={suggested}
                onUse={(links) => {
                  for (const { art, url } of links) {
                    field.pushValue({ name: "", url, type: art })
                  }
                  onSuggestionDone()
                }}
                onDismiss={() => onSuggestionDone()}
              />
            )}
          </fieldset>
        )}
      </form.Field>
    )
  },
})
