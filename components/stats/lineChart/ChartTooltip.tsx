import { formatLongDay } from "@/src/lib/formatMoment"
import { type ChartSeries, formatCount, valueAt } from "./chartGeometry"

type ChartTooltipProps = {
  day: string
  dayIndex: number
  series: ChartSeries[]
  left: number
}

/** All values of the chosen day; screen readers get them from the slider */
export function ChartTooltip({
  day,
  dayIndex,
  series,
  left,
}: ChartTooltipProps) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 z-10 w-40 rounded-md border bg-popover px-3 py-2 text-sm shadow-md"
      style={{ left }}
    >
      <div className="mb-1 text-sm text-muted-foreground">
        {formatLongDay(day)}
      </div>
      {series.map((s) => (
        <div key={s.key} className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="inline-block h-0.5 w-3 rounded-full"
            style={{ backgroundColor: s.color }}
          />
          <span className="font-semibold tabular-nums">
            {formatCount(valueAt(s, dayIndex))}
          </span>
          <span className="text-muted-foreground">{s.label}</span>
        </div>
      ))}
    </div>
  )
}
