import { Button } from "@components/ui/button"
import { PlusIcon, TrashIcon } from "lucide-react"
import { Input } from "@/components/ui/input"
import type { ItemProperty } from "@/src/app/types"
import { withSuggestedProperties } from "@/src/lib/itemProperties"
import { errorProps, FieldMessage } from "./fieldErrors"
import { itemFormShape, withItemForm } from "./itemForm"
import { PropertySuggestions } from "./PropertySuggestions"

/**
 * The properties of the item form (UX-057): one row per detail with its
 * name and value, e.g. "Durchmesser" and "6 mm"
 */
export const ItemPropertyFields = withItemForm({
  defaultValues: itemFormShape,
  props: {} as {
    /** The AI's properties, until they are taken or dismissed (AI-008) */
    suggested?: ItemProperty[]
    /** Property names other items have */
    knownNames: string[]
    onSuggestionDone: () => void
  },
  render: function ItemPropertyFields({
    form,
    suggested,
    knownNames,
    onSuggestionDone,
  }) {
    return (
      <form.Field name="properties" mode="array">
        {(field) => {
          const properties = field.state.value ?? []
          return (
            <fieldset className="grid gap-3">
              <legend className="text-sm font-medium">Eigenschaften</legend>
              <p className="text-sm text-muted-foreground">
                Was nur manche Dinge haben, z. B. Durchmesser: 6 mm oder
                Arbeitsspeicher: 16 GB.
              </p>
              {properties.length > 0 && (
                <ul className="grid gap-2">
                  {properties.map((_, index) => {
                    const number = index + 1
                    return (
                      <li
                        // biome-ignore lint/suspicious/noArrayIndexKey: properties have no stable id; keying by content would remount inputs on every keystroke
                        key={index}
                        className="grid grid-cols-[1fr_1fr_auto] items-start gap-2"
                      >
                        <form.Field name={`properties[${index}].name`}>
                          {(sub) => (
                            <div className="grid gap-1">
                              <Input
                                {...errorProps(sub)}
                                aria-label={`Name der Eigenschaft ${number}`}
                                placeholder="Name"
                                value={sub.state.value}
                                onBlur={sub.handleBlur}
                                onChange={(e) =>
                                  sub.handleChange(e.target.value)
                                }
                              />
                              <FieldMessage field={sub} />
                            </div>
                          )}
                        </form.Field>
                        <form.Field name={`properties[${index}].value`}>
                          {(sub) => (
                            <div className="grid gap-1">
                              <Input
                                {...errorProps(sub)}
                                aria-label={`Wert der Eigenschaft ${number}`}
                                placeholder="Wert"
                                value={sub.state.value}
                                onBlur={sub.handleBlur}
                                onChange={(e) =>
                                  sub.handleChange(e.target.value)
                                }
                              />
                              <FieldMessage field={sub} />
                            </div>
                          )}
                        </form.Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-11"
                          aria-label={`Eigenschaft ${number} entfernen`}
                          onClick={() => field.removeValue(index)}
                        >
                          <TrashIcon aria-hidden="true" />
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
              <FieldMessage field={field} />
              <Button
                type="button"
                variant="outline"
                className="h-11 justify-self-start"
                onClick={() => field.pushValue({ name: "", value: "" })}
              >
                <PlusIcon aria-hidden="true" />
                Eigenschaft hinzufügen
              </Button>
              {suggested && suggested.length > 0 && (
                <PropertySuggestions
                  properties={suggested}
                  knownNames={knownNames}
                  onUse={() => {
                    field.setValue(
                      withSuggestedProperties(properties, suggested),
                    )
                    onSuggestionDone()
                  }}
                  onDismiss={onSuggestionDone}
                />
              )}
            </fieldset>
          )
        }}
      </form.Field>
    )
  },
})
