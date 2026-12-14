import { formatShortDay } from "@/src/lib/formatMoment"
import {
  areaPath,
  type ChartScales,
  type ChartSeries,
  formatCount,
  HEIGHT,
  linePath,
  PAD,
  valueAt,
  xLabelAnchor,
  xLabelIndexes,
} from "./chartGeometry"

// Chart chrome: recessive hairlines, per light/dark mode in styles.css
const GRID = "var(--chart-grid)"
const BASELINE = "var(--chart-baseline)"

type ChartPlotProps = {
  width: number
  days: string[]
  series: ChartSeries[]
  ticks: number[]
  scales: ChartScales
  /** The chosen day, null when none is */
  shown: number | null
  /** Fill the area under the line: for a chart with a single series */
  filled: boolean
}

/** The drawing: axes, one line per series, and the chosen day's marker */
export function ChartPlot({
  width,
  days,
  series,
  ticks,
  scales,
  shown,
  filled,
}: ChartPlotProps) {
  const last = days.length - 1
  // SVG paints in order, so the first series ends up in front
  const backToFront = [...series].reverse()
  return (
    <svg
      width={width}
      height={HEIGHT}
      aria-hidden="true"
      className="block overflow-visible"
    >
      <ValueAxis width={width} ticks={ticks} scales={scales} />
      <DayAxis days={days} scales={scales} />
      <Lines
        series={series}
        filled={filled}
        backToFront={backToFront}
        last={last}
        scales={scales}
      />
      <DayMarker
        backToFront={backToFront}
        shown={shown}
        last={last}
        scales={scales}
      />
    </svg>
  )
}

/** Horizontal grid lines with their values on the left */
function ValueAxis({
  width,
  ticks,
  scales: { y },
}: {
  width: number
  ticks: number[]
  scales: ChartScales
}) {
  return ticks.map((tick) => (
    <g key={tick}>
      <line
        x1={PAD.left}
        x2={width - PAD.right}
        y1={y(tick)}
        y2={y(tick)}
        stroke={tick === 0 ? BASELINE : GRID}
        strokeWidth={1}
      />
      <text
        x={PAD.left - 8}
        y={y(tick)}
        dy="0.32em"
        textAnchor="end"
        className="fill-muted-foreground text-sm tabular-nums"
      >
        {formatCount(tick)}
      </text>
    </g>
  ))
}

/** A few day labels along the bottom */
function DayAxis({ days, scales }: { days: string[]; scales: ChartScales }) {
  const last = days.length - 1
  return xLabelIndexes(days.length, scales.plotWidth).map((i) => {
    const day = days[i]
    // Without days there is no label to write
    if (day === undefined) return null
    return (
      <text
        key={day}
        x={scales.x(i)}
        y={HEIGHT - 6}
        textAnchor={xLabelAnchor(i, last)}
        className="fill-muted-foreground text-sm tabular-nums"
      >
        {formatShortDay(day)}
      </text>
    )
  })
}

/** One line per series; a single series also gets its area filled */
function Lines({
  series,
  filled,
  backToFront,
  last,
  scales,
}: {
  series: ChartSeries[]
  filled: boolean
  backToFront: ChartSeries[]
  last: number
  scales: ChartScales
}) {
  const onlySeries = filled && series.length === 1 ? series[0] : undefined
  return (
    <>
      {onlySeries && (
        <path
          d={areaPath(onlySeries.values, last, scales)}
          fill={onlySeries.color}
          fillOpacity={0.1}
        />
      )}
      {backToFront.map((s) => (
        <path
          key={s.key}
          d={linePath(s.values, scales)}
          fill="none"
          stroke={s.color}
          strokeWidth={2}
          strokeDasharray={s.dash}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
    </>
  )
}

/**
 * A crosshair on the chosen day, and that day's values (today's without a
 * choice) as dots with a ring in the surface color, so they stay apart
 * where lines cross
 */
function DayMarker({
  backToFront,
  shown,
  last,
  scales: { x, y, plotHeight },
}: {
  backToFront: ChartSeries[]
  shown: number | null
  last: number
  scales: ChartScales
}) {
  const day = shown ?? last
  return (
    <>
      {shown !== null && (
        <line
          x1={x(shown)}
          x2={x(shown)}
          y1={PAD.top}
          y2={PAD.top + plotHeight}
          stroke={BASELINE}
          strokeWidth={1}
        />
      )}
      {backToFront.map((s) => (
        <circle
          key={s.key}
          cx={x(day)}
          cy={y(valueAt(s, day))}
          r={4}
          fill={s.color}
          stroke="var(--background)"
          strokeWidth={2}
        />
      ))}
    </>
  )
}
