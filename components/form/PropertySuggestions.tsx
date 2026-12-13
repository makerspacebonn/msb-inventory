import { SparklesIcon } from "lucide-react"
import type { ItemProperty } from "@/src/app/types"
import { SuggestionButtons } from "./SuggestionButtons"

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
    <fieldset
      aria-label="KI-Vorschlag für Eigenschaften"
      className="mt-1.5 min-w-0 pl-3 border-l-2 border-brand"
    >
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-1">
        <SparklesIcon className="w-3 h-3 text-brand" aria-hidden="true" />
        <span>KI-Vorschlag</span>
      </div>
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
      <SuggestionButtons onUse={onUse} onDismiss={onDismiss} />
    </fieldset>
  )
}
