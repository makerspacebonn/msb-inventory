import { Button } from "@components/ui/button"
import { CheckIcon, SparklesIcon, XIcon } from "lucide-react"
import type { ReactNode } from "react"

/** Takes or drops a suggestion of the AI analysis */
export function SuggestionButtons({
  onUse,
  onDismiss,
}: {
  /** Left out when there is nothing to take */
  onUse?: () => void
  onDismiss: () => void
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {onUse && (
        <Button type="button" variant="outline" size="sm" onClick={onUse}>
          <CheckIcon />
          Übernehmen
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" onClick={onDismiss}>
        <XIcon />
        Verwerfen
      </Button>
    </div>
  )
}

/**
 * A suggestion of the AI analysis under its field: marked as such, with
 * what it suggests and the buttons to take or drop it
 */
export function SuggestionBox({
  label,
  onUse,
  onDismiss,
  children,
}: {
  /** What screen readers call it, e.g. "KI-Vorschlag für Tags" */
  label: string
  /** Left out when there is nothing to take */
  onUse?: () => void
  onDismiss: () => void
  children: ReactNode
}) {
  return (
    <fieldset
      aria-label={label}
      className="mt-1.5 min-w-0 pl-3 border-l-2 border-brand"
    >
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-1">
        <SparklesIcon className="w-3 h-3 text-brand" aria-hidden="true" />
        <span>KI-Vorschlag</span>
      </div>
      {children}
      <SuggestionButtons onUse={onUse} onDismiss={onDismiss} />
    </fieldset>
  )
}
