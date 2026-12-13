import { Button } from "@components/ui/button"

/**
 * Two choices side by side as buttons, the chosen one filled ("Jetzt" or
 * "Später", "Für mich" or "Für Externe")
 */
export function ChoicePair({
  legend,
  first,
  second,
  secondChosen,
  onChoose,
}: {
  /** For screen readers: what is chosen */
  legend: string
  first: { label: string; disabled?: boolean }
  second: { label: string }
  secondChosen: boolean
  onChoose: (second: boolean) => void
}) {
  return (
    <fieldset className="grid grid-cols-2 gap-2">
      <legend className="sr-only">{legend}</legend>
      <Button
        type="button"
        variant={secondChosen ? "outline" : "default"}
        className="h-11"
        aria-pressed={!secondChosen}
        disabled={first.disabled}
        onClick={() => onChoose(false)}
      >
        {first.label}
      </Button>
      <Button
        type="button"
        variant={secondChosen ? "default" : "outline"}
        className="h-11"
        aria-pressed={secondChosen}
        onClick={() => onChoose(true)}
      >
        {second.label}
      </Button>
    </fieldset>
  )
}
