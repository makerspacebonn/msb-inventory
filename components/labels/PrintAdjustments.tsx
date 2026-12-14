import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import { useId } from "react"
import { type Offset, offsetValue } from "@/src/lib/labelSheetPrint"

export function PrintAdjustments({
  offset,
  onOffsetChange,
  outlines,
  onOutlinesChange,
  onTestPage,
  disabled,
}: {
  offset: Offset
  onOffsetChange: (offset: Offset) => void
  outlines: boolean
  onOutlinesChange: (outlines: boolean) => void
  onTestPage: () => void
  disabled: boolean
}) {
  const offsetXId = useId()
  const offsetYId = useId()
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-3 text-muted-foreground">
        Feinjustierung für den Drucker
      </summary>
      <div className="mt-3 space-y-3 pl-4 border-l">
        <p className="text-muted-foreground">
          Verschiebt alle Etiketten, falls der Drucker versetzt druckt. Zum
          Prüfen eine Probeseite auf Normalpapier drucken und auf einen Bogen
          legen.
        </p>
        <div className="flex flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor={offsetXId}>Nach rechts (mm)</label>
            <Input
              id={offsetXId}
              type="number"
              step="0.5"
              value={offset.x}
              onChange={(e) =>
                onOffsetChange({ ...offset, x: offsetValue(e.target.value) })
              }
              className="w-20"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor={offsetYId}>Nach unten (mm)</label>
            <Input
              id={offsetYId}
              type="number"
              step="0.5"
              value={offset.y}
              onChange={(e) =>
                onOffsetChange({ ...offset, y: offsetValue(e.target.value) })
              }
              className="w-20"
            />
          </div>
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            className="size-5 shrink-0"
            checked={outlines}
            onChange={(e) => onOutlinesChange(e.target.checked)}
          />
          Rahmen um die Etiketten drucken
        </label>
        <Button
          variant="outline"
          size="sm"
          onClick={onTestPage}
          disabled={disabled}
        >
          Probeseite (nur Rahmen)
        </Button>
      </div>
    </details>
  )
}
