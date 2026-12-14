import { cn } from "@/lib/utils"
import type { ChartSeries } from "./chartGeometry"

type ChartLegendProps = {
  series: ChartSeries[]
  hidden: ReadonlySet<string>
  /** Whether the line may be hidden; the last visible one may not */
  canHide: (key: string) => boolean
  onToggle: (key: string) => void
}

/**
 * Key for the series, with each line's colour and pattern. Each entry is a
 * switch that hides or shows its line. A single series needs none
 */
export function ChartLegend({
  series,
  hidden,
  canHide,
  onToggle,
}: ChartLegendProps) {
  if (series.length <= 1) return null
  return (
    <ul className="flex flex-wrap gap-x-2 text-sm text-muted-foreground">
      {series.map((s) => {
        const shown = !hidden.has(s.key)
        return (
          <li key={s.key}>
            <button
              type="button"
              aria-pressed={shown}
              disabled={shown && !canHide(s.key)}
              title={
                shown && !canHide(s.key)
                  ? "Eine Linie bleibt immer sichtbar"
                  : undefined
              }
              onClick={() => onToggle(s.key)}
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:hover:bg-transparent",
                // Text keeps its contrast; the line sample fades
                !shown && "line-through [&>svg]:opacity-30",
              )}
            >
              <svg
                aria-hidden="true"
                width="20"
                height="4"
                className="shrink-0"
              >
                <line
                  x1="2"
                  y1="2"
                  x2="18"
                  y2="2"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeDasharray={s.dash}
                  strokeLinecap="round"
                />
              </svg>
              {s.label}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
