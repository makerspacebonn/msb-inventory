import { CategoryCombobox } from "@components/form/CategoryCombobox"
import { errorProps, FieldMessage } from "@components/form/fieldErrors"
import { itemFormShape, withItemForm } from "@components/form/itemForm"
import { FieldContent, FieldLabel } from "@/components/ui/field"
import type { AiSuggestions } from "@/src/hooks/useAiSuggestions"
import { categorySuggestion } from "@/src/lib/itemSubmit"
import { FieldSuggestion } from "./AiSuggestion"

/** The item's category, picked from the known ones or a new one */
export const ItemCategoryField = withItemForm({
  defaultValues: itemFormShape,
  props: {} as { categories: string[]; suggestions: AiSuggestions },
  render: function ItemCategoryField({ form, categories, suggestions }) {
    const suggested = categorySuggestion(suggestions.data)
    return (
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
            <FieldSuggestion
              suggestions={suggestions}
              name="category"
              value={suggested.value}
              onUse={field.handleChange}
              label={suggested.label}
            />
          </FieldContent>
        )}
      </form.Field>
    )
  },
})
