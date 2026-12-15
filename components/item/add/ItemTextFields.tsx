import { errorProps, FieldMessage } from "@components/form/fieldErrors"
import { itemFormShape, withItemForm } from "@components/form/itemForm"
import { useRef } from "react"
import { FieldContent, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { AiSuggestions } from "@/src/hooks/useAiSuggestions"
import { FieldSuggestion } from "./AiSuggestion"
import { growSoon, growTextarea, useGrowForItem } from "./growingTextarea"

type TextFieldProps = {
  suggestions: AiSuggestions
  /** The item being edited, so the text boxes grow to its text; else null */
  existingItem: unknown
}

/** The item's name and its description, which grows with its text */
export const ItemNameFields = withItemForm({
  defaultValues: itemFormShape,
  props: {} as TextFieldProps,
  render: function ItemNameFields({ form, suggestions, existingItem }) {
    const descriptionRef = useRef<HTMLTextAreaElement>(null)
    useGrowForItem(descriptionRef, existingItem)
    const ai = suggestions.data

    return (
      <>
        <form.Field name="name">
          {(field) => (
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
              <FieldSuggestion
                suggestions={suggestions}
                name="name"
                value={ai?.bezeichnung}
                onUse={field.handleChange}
              />
            </FieldContent>
          )}
        </form.Field>
        <form.Field name="description">
          {(field) => (
            <FieldContent>
              <FieldLabel htmlFor={field.name}>Beschreibung</FieldLabel>
              <Textarea
                ref={descriptionRef}
                id={field.name}
                {...errorProps(field)}
                name={field.name}
                value={field.state.value ?? ""}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                  growTextarea(e.target)
                }}
                className="resize-none overflow-hidden"
              />
              <FieldMessage field={field} />
              <FieldSuggestion
                suggestions={suggestions}
                name="description"
                value={ai?.beschreibung_kurz}
                onUse={(v) => {
                  field.handleChange(v)
                  growSoon(descriptionRef)
                }}
              />
            </FieldContent>
          )}
        </form.Field>
      </>
    )
  },
})

/** Who made the item and which model it is */
export const ItemMakerFields = withItemForm({
  defaultValues: itemFormShape,
  props: {} as { suggestions: AiSuggestions },
  render: function ItemMakerFields({ form, suggestions }) {
    const ai = suggestions.data
    return (
      <>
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
              <FieldSuggestion
                suggestions={suggestions}
                name="manufacturer"
                value={ai?.hersteller}
                onUse={field.handleChange}
              />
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
              <FieldSuggestion
                suggestions={suggestions}
                name="model"
                value={ai?.modell}
                onUse={field.handleChange}
              />
            </FieldContent>
          )}
        </form.Field>
      </>
    )
  },
})

/** Further information, in a text box that grows with its text */
export const ItemMoreInfoField = withItemForm({
  defaultValues: itemFormShape,
  props: {} as TextFieldProps,
  render: function ItemMoreInfoField({ form, suggestions, existingItem }) {
    const morestuffRef = useRef<HTMLTextAreaElement>(null)
    useGrowForItem(morestuffRef, existingItem)

    return (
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
                growTextarea(e.target)
              }}
              className="resize-none overflow-hidden"
            />
            <FieldMessage field={field} />
            <FieldSuggestion
              suggestions={suggestions}
              name="morestuff"
              value={suggestions.data?.zusatzinfos}
              onUse={(v) => {
                field.handleChange(v)
                growSoon(morestuffRef)
              }}
            />
          </FieldContent>
        )}
      </form.Field>
    )
  },
})
