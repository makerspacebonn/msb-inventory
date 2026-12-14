import { useId, useRef, useState } from "react"
import { ChartLegend } from "./lineChart/ChartLegend"
import { ChartPlot } from "./lineChart/ChartPlot"
import { ChartTable } from "./lineChart/ChartTable"
import { ChartTooltip } from "./lineChart/ChartTooltip"
import {
  type ChartSeries,
  chartScales,
  dayText,
  HEIGHT,
  maxValue,
  niceTicks,
  tooltipLeft,
} from "./lineChart/chartGeometry"
import { canHide, toggleHidden } from "./lineChart/hiddenSeries"
import { useActiveDay } from "./lineChart/useActiveDay"
import { useElementWidth } from "./lineChart/useElementWidth"

export type { ChartSeries } from "./lineChart/chartGeometry"

type LineChartProps = {
  title: string
  /** Calendar days (YYYY-MM-DD), one per value */
  days: string[]
  /** Legend order; where lines overlap, the first one is in front */
  series: ChartSeries[]
}

/**
 * Values per day as lines, for the activity statistics. Hover or the arrow
 * keys show all values of a day; the table below has every value without
 * hovering. The legend hides and shows lines; the scale follows the visible
 */
export function LineChart({ title, days, series }: LineChartProps) {
  const wrapper = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const width = useElementWidth(wrapper)
  const { visible, legend } = useHiddenSeries(series)
  const ticks = niceTicks(maxValue(visible))
  const scales = chartScales(width, days.length, ticks)
  const { active, handlers } = useActiveDay(
    wrapper,
    days.length,
    scales.plotWidth,
  )
  const last = days.length - 1
  const activeDay = active === null ? undefined : days[active]

  return (
    <figure className="space-y-3" aria-labelledby={titleId}>
      <figcaption id={titleId} className="font-medium">
        {title}
      </figcaption>
      <ChartLegend series={series} {...legend} />

      {/* A slider over the days: the arrow keys pick a day, and screen
          readers announce its values */}
      <div
        ref={wrapper}
        role="slider"
        aria-label={`${title}, Tag wählen`}
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={active ?? last}
        aria-valuetext={dayText(days, visible, active ?? last)}
        tabIndex={0}
        className="relative touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ height: HEIGHT }}
        {...handlers}
      >
        {width > 0 && (
          <ChartPlot
            width={width}
            days={days}
            series={visible}
            ticks={ticks}
            scales={scales}
            shown={active}
            filled={series.length === 1}
          />
        )}
        {active !== null && activeDay !== undefined && (
          <ChartTooltip
            day={activeDay}
            dayIndex={active}
            series={visible}
            left={tooltipLeft(scales.x(active), width)}
          />
        )}
      </div>

      <ChartTable title={title} days={days} series={series} />
    </figure>
  )
}

/** The lines the legend hasn't hidden, and what the legend needs to toggle them */
function useHiddenSeries(series: ChartSeries[]) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set())
  const keys = series.map((s) => s.key)
  return {
    visible: series.filter((s) => !hidden.has(s.key)),
    legend: {
      hidden,
      canHide: (key: string) => canHide(hidden, key, keys),
      onToggle: (key: string) =>
        setHidden((now) => toggleHidden(now, key, keys)),
    },
  }
}
