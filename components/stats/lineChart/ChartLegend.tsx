import type { ChartSeries } from "./chartGeometry"

/** Colour key for the series; a single series needs none */
export function ChartLegend({ series }: { series: ChartSeries[] }) {
  if (series.length <= 1) return null
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
      {series.map((s) => (
        <li key={s.key} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className="inline-block h-0.5 w-4 rounded-full"
            style={{ backgroundColor: s.color }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  )
}
