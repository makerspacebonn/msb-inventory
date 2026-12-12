import { Button } from "@components/ui/button"
import { CheckIcon, XIcon } from "lucide-react"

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
