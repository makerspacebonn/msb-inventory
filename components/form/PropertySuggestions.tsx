import type { ItemProperty } from "@/src/app/types"
import { SuggestionBox } from "./SuggestionButtons"

/**
 * The properties the AI suggested (AI-008); a name no other item has yet
 * is marked as new, so a new spelling of a known name stands out
 */
export function PropertySuggestions({
  properties,
  knownNames,
  onUse,
  onDismiss,
}: {
  properties: ItemProperty[]
  knownNames: readonly string[]
  onUse: () => void
  onDismiss: () => void
}) {
  const known = new Set(knownNames.map((name) => name.toLowerCase()))
  return (
    <SuggestionBox
      label="KI-Vorschlag für Eigenschaften"
      onUse={onUse}
      onDismiss={onDismiss}
    >
      <ul className="space-y-1 mb-2 text-sm">
        {properties.map(({ name, value }) => (
          <li key={name} className="break-words">
            <span className="font-medium">{name}:</span> {value}
            {!known.has(name.toLowerCase()) && (
              <span className="text-muted-foreground"> (neu)</span>
            )}
          </li>
        ))}
      </ul>
    </SuggestionBox>
  )
}
