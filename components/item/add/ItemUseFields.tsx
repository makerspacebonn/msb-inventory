import { itemFormShape, withItemForm } from "@components/form/itemForm"
import { MaxLendingDaysField } from "@components/form/MaxLendingDaysField"
import { FieldContent } from "@/components/ui/field"
import type { AiSuggestions } from "@/src/hooks/useAiSuggestions"
import { consumableSuggestion } from "@/src/lib/itemSubmit"
import { FieldSuggestion } from "./AiSuggestion"

/**
 * How the item is used: whether it gets used up, and whether and how long
 * it may be lent (LEND-002)
 */
export const ItemUseFields = withItemForm({
  defaultValues: itemFormShape,
  props: {} as { suggestions: AiSuggestions },
  render: function ItemUseFields({ form, suggestions }) {
    return (
      <>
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
              <p id="consumable-hint" className="text-sm text-muted-foreground">
                Wird aufgebraucht, wie Kleber oder Schrauben. Dann kann man es
                als leer melden.
              </p>
              <FieldSuggestion
                suggestions={suggestions}
                name="consumable"
                value={consumableSuggestion(
                  suggestions.data,
                  field.state.value,
                )}
                onUse={() => field.handleChange(true)}
              />
            </FieldContent>
          )}
        </form.Field>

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
      </>
    )
  },
})
