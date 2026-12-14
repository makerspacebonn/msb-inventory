import { FieldMessage } from "@components/form/fieldErrors"
import { itemFormShape, withItemForm } from "@components/form/itemForm"
import { TagPicker } from "@components/form/TagPicker"
import { FieldContent, FieldLabel } from "@/components/ui/field"
import type { AiSuggestions } from "@/src/hooks/useAiSuggestions"
import { addTags, suggestionsFor } from "@/src/lib/tagInput"
import { InlineTagsSuggestion } from "./AiSuggestion"

/** The item's tags, with the AI's tags the item doesn't have yet */
export const ItemTagsField = withItemForm({
  defaultValues: itemFormShape,
  props: {} as { suggestions: AiSuggestions },
  render: function ItemTagsField({ form, suggestions }) {
    return (
      <form.Field name="tags">
        {(field) => {
          // Accepting the AI's tags adds to the tags entered so far
          // instead of replacing them
          const current = field.state.value ?? []
          const newTags = suggestionsFor(
            suggestions.data?.schlagworte ?? [],
            current,
          )
          return (
            <FieldContent>
              <FieldLabel htmlFor={field.name}>Tags</FieldLabel>
              <TagPicker
                id={field.name}
                tags={field.state.value ?? []}
                onChange={(next) => field.handleChange(next)}
              />
              <FieldMessage field={field} />
              {newTags.length > 0 && !suggestions.isDismissed("tags") && (
                <InlineTagsSuggestion
                  tags={newTags}
                  onUse={() => {
                    field.handleChange(addTags(current, newTags))
                    suggestions.dismiss("tags")
                  }}
                  onDismiss={() => suggestions.dismiss("tags")}
                />
              )}
            </FieldContent>
          )
        }}
      </form.Field>
    )
  },
})
