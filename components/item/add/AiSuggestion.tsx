import { SuggestionBox } from "@components/form/SuggestionButtons"
import { Badge } from "@components/ui/badge"
import type { AiSuggestions } from "@/src/hooks/useAiSuggestions"

/**
 * The AI's suggestion for one field, until it is used or dismissed;
 * `label` is what is shown, if not the value itself
 */
export function FieldSuggestion({
  suggestions,
  name,
  value,
  onUse,
  label = value,
}: {
  suggestions: AiSuggestions
  /** The field it is for; using or dismissing it hides it */
  name: string
  value: string | null | undefined
  onUse: (value: string) => void
  label?: string | null
}) {
  if (!value || !label || suggestions.isDismissed(name)) return null
  return (
    <InlineSuggestion
      value={label}
      onUse={() => {
        onUse(value)
        suggestions.dismiss(name)
      }}
      onDismiss={() => suggestions.dismiss(name)}
    />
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
    <SuggestionBox
      label={`KI-Vorschlag: ${value}`}
      onUse={onUse}
      onDismiss={onDismiss}
    >
      <p className="text-sm text-foreground/80 mb-2">{value}</p>
    </SuggestionBox>
  )
}

export function InlineTagsSuggestion({
  tags,
  onUse,
  onDismiss,
}: {
  tags: string[]
  onUse: () => void
  onDismiss: () => void
}) {
  return (
    <SuggestionBox
      label="KI-Vorschlag für Tags"
      onUse={onUse}
      onDismiss={onDismiss}
    >
      <div className="flex flex-wrap gap-1 mb-2">
        {tags.map((tag) => (
          <Badge key={tag} variant="secondary">
            {tag}
          </Badge>
        ))}
      </div>
    </SuggestionBox>
  )
}
