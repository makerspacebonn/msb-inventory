import { labelPosition, startLabelState } from "@/src/lib/labelSheetPrint"
import { type LabelTemplate, labelsPerSheet } from "@/src/lib/labelSheets"

const STATE_CLASSES = {
  used: "bg-muted text-muted-foreground/50 border-dashed",
  printed: "bg-brand text-brand-foreground border-brand",
  free: "bg-background hover:border-brand",
} as const

// Grid of the sheet's labels: click the first free one. Used labels are
// greyed out, the ones that will be printed on this sheet are highlighted.
export function StartLabelGrid({
  template,
  start,
  labelCount,
  onSelect,
}: {
  template: LabelTemplate
  start: number
  labelCount: number
  onSelect: (index: number) => void
}) {
  const perSheet = labelsPerSheet(template)
  const { row, column } = labelPosition(start, template)
  return (
    <div className="space-y-2">
      <div
        className="grid gap-1 max-w-56 mx-auto p-2 border rounded-md bg-muted/30"
        style={{
          gridTemplateColumns: `repeat(${template.columns}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: perSheet }, (_, index) => {
          const state = startLabelState(index, start, labelCount)
          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: label positions are fixed
              key={index}
              type="button"
              aria-label={`Etikett ${index + 1}`}
              aria-pressed={index === start}
              onClick={() => onSelect(index)}
              className={`w-full min-h-11 rounded-sm border text-sm tabular-nums transition-colors ${
                STATE_CLASSES[state]
              } ${index === start ? "ring-2 ring-ring" : ""}`}
              style={{
                aspectRatio: `${template.labelWidth} / ${template.labelHeight}`,
              }}
            >
              {index + 1}
            </button>
          )
        })}
      </div>
      <p className="text-sm text-muted-foreground text-center">
        Beginnt bei Etikett {start + 1} (Zeile {row}, Spalte {column})
      </p>
    </div>
  )
}
