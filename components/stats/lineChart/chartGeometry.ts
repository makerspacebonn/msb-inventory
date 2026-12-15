import { formatLongDay } from "@/src/lib/formatMoment"

export type ChartSeries = {
  key: string
  label: string
  /** A CSS colour, e.g. var(--chart-create) (see the activity page) */
  color: string
  /** SVG stroke-dasharray, so lines differ by more than colour; solid without */
  dash?: string
  values: number[]
}

export const HEIGHT = 200
export const PAD = { top: 12, right: 12, bottom: 24, left: 36 }
const TOOLTIP_WIDTH = 160

/** Where days and values land on the chart, in pixels */
export type ChartScales = {
  x: (dayIndex: number) => number
  y: (value: number) => number
  plotWidth: number
  plotHeight: number
}

/** A count as the German UI writes it, e.g. 1.234 */
export function formatCount(count: number): string {
  return count.toLocaleString("de-DE")
}

/** A series' value on a day; a day without a value counts as 0 */
export function valueAt(series: ChartSeries, dayIndex: number): number {
  return series.values[dayIndex] ?? 0
}

/** "Do., 05.11.2026: 3 Hinzugefügt, 1 Geändert" */
export function dayText(
  days: string[],
  series: ChartSeries[],
  index: number,
): string {
  const day = days[index]
  if (!day) return ""
  const values = series
    .map((s) => `${formatCount(valueAt(s, index))} ${s.label}`)
    .join(", ")
  return `${formatLongDay(day)}: ${values}`
}

/** The largest value of all series, at least 0 */
export function maxValue(series: ChartSeries[]): number {
  return Math.max(0, ...series.flatMap((s) => s.values))
}

/**
 * Clean axis steps (1, 2, 5 × 10^n) with at most five ticks above zero.
 * Counts are whole, so a step is never below 1 (UX-068)
 */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1]
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = Math.max(
    1,
    [1, 2, 5, 10].map((f) => f * power).find((s) => s >= rough) ?? power * 10,
  )
  const top = Math.max(step, Math.ceil(max / step) * step)
  const ticks: number[] = []
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v))
  return ticks
}

/** A few evenly spread days for the x axis, always the first and last */
export function xLabelIndexes(count: number, width: number): number[] {
  const slots = Math.max(2, Math.min(count, Math.floor(width / 110)))
  if (count <= 1) return [0]
  return [
    ...new Set(
      Array.from({ length: slots }, (_, i) =>
        Math.round((i * (count - 1)) / (slots - 1)),
      ),
    ),
  ]
}

/** The x axis label at the edges hugs the edge, the others sit centred */
export function xLabelAnchor(index: number, last: number) {
  if (index === 0) return "start"
  if (index === last) return "end"
  return "middle"
}

/** Days spread over the plot width, values from 0 up to the top tick */
export function chartScales(
  width: number,
  dayCount: number,
  ticks: number[],
): ChartScales {
  // niceTicks always returns at least [0, 1]
  const top = ticks.at(-1) ?? 1
  const plotWidth = Math.max(0, width - PAD.left - PAD.right)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  return {
    x: (i) => PAD.left + (dayCount > 1 ? (i / (dayCount - 1)) * plotWidth : 0),
    y: (v) => PAD.top + plotHeight - (v / top) * plotHeight,
    plotWidth,
    plotHeight,
  }
}

/** SVG path through one value per day */
export function linePath(values: number[], { x, y }: ChartScales): string {
  return values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")
}

/** The line closed down to the zero line, to fill the area below it */
export function areaPath(
  values: number[],
  last: number,
  scales: ChartScales,
): string {
  const { x, y } = scales
  return `${linePath(values, scales)}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`
}

/**
 * The day nearest to a pointer position (pixels from the chart's left
 * edge), so the crosshair snaps to a date; undefined without days
 */
export function nearestDay(
  offsetX: number,
  plotWidth: number,
  dayCount: number,
): number | undefined {
  if (dayCount === 0) return undefined
  const ratio = (offsetX - PAD.left) / (plotWidth || 1)
  const index = Math.round(ratio * (dayCount - 1))
  return Math.min(dayCount - 1, Math.max(0, index))
}

/** The tooltip centred over the day, kept inside the chart's width */
export function tooltipLeft(dayX: number, width: number): number {
  return Math.min(Math.max(dayX - TOOLTIP_WIDTH / 2, 0), width - TOOLTIP_WIDTH)
}
