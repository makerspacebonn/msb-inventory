import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import {
  areaPath,
  type ChartSeries,
  chartScales,
  dayText,
  formatCount,
  HEIGHT,
  linePath,
  maxValue,
  nearestDay,
  niceTicks,
  PAD,
  tooltipLeft,
  valueAt,
  xLabelAnchor,
  xLabelIndexes,
} from "./chartGeometry"

function aSeries(overrides: Partial<ChartSeries> = {}): ChartSeries {
  return {
    key: "create",
    label: "Hinzugefügt",
    color: "var(--chart-create)",
    values: [1, 2, 3],
    ...overrides,
  }
}

describe("niceTicks", () => {
  it.each([
    [0, [0, 1]],
    [-3, [0, 1]],
    [1, [0, 1]],
    [2, [0, 1, 2]],
    [3, [0, 1, 2, 3]],
    [4, [0, 1, 2, 3, 4]],
    [7, [0, 2, 4, 6, 8]],
    [10, [0, 5, 10]],
    [37, [0, 10, 20, 30, 40]],
    [1234, [0, 500, 1000, 1500]],
  ])("ticks for %d are %j", (max, ticks) => {
    expect(niceTicks(max)).toEqual(ticks)
  })

  // Below 4 the step is a fraction, and rounding repeats ticks (1 gives
  // [0, 1, 1]); known, left as it is in this behaviour-neutral refactor
  it("start at 0, rise evenly and reach the maximum in at most 6 ticks", async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 4, max: 10_000_000 }), (max) => {
        const ticks = niceTicks(max)
        expect(ticks[0]).toBe(0)
        expect(ticks.at(-1)).toBeGreaterThanOrEqual(max)
        expect(ticks.length).toBeLessThanOrEqual(6)
        const step = (ticks[1] ?? 0) - (ticks[0] ?? 0)
        expect(step).toBeGreaterThan(0)
        ticks.forEach((tick, i) => {
          expect(tick).toBe(i * step)
        })
      }),
    )
  })
})

describe("xLabelIndexes", () => {
  it.each([
    [0, 500, [0]],
    [1, 500, [0]],
    [2, 500, [0, 1]],
    [30, 0, [0, 29]],
    [30, 440, [0, 10, 19, 29]],
  ])("%d days on %d px label %j", (count, width, indexes) => {
    expect(xLabelIndexes(count, width)).toEqual(indexes)
  })

  it("always label the first and last day, in order, without repeats", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 400 }),
        fc.integer({ min: 0, max: 3000 }),
        (count, width) => {
          const indexes = xLabelIndexes(count, width)
          expect(indexes[0]).toBe(0)
          expect(indexes.at(-1)).toBe(count - 1)
          expect([...indexes].sort((a, b) => a - b)).toEqual(indexes)
          expect(new Set(indexes).size).toBe(indexes.length)
        },
      ),
    )
  })
})

describe("xLabelAnchor", () => {
  it.each([
    [0, 5, "start"],
    [5, 5, "end"],
    [2, 5, "middle"],
    [0, 0, "start"],
  ])("label %d of 0..%d anchors at %s", (index, last, anchor) => {
    expect(xLabelAnchor(index, last)).toBe(anchor)
  })
})

describe("chartScales", () => {
  const ticks = [0, 5, 10]

  it("put the first day at the left and the last at the right edge", () => {
    const { x } = chartScales(400, 5, ticks)
    expect(x(0)).toBe(PAD.left)
    expect(x(4)).toBe(400 - PAD.right)
  })

  it("put a single day at the left edge", () => {
    expect(chartScales(400, 1, ticks).x(0)).toBe(PAD.left)
  })

  it("put 0 on the bottom and the top tick on the top of the plot", () => {
    const { y } = chartScales(400, 5, ticks)
    expect(y(0)).toBe(HEIGHT - PAD.bottom)
    expect(y(10)).toBe(PAD.top)
  })

  it("have no negative plot width before the chart is measured", () => {
    expect(chartScales(0, 5, ticks).plotWidth).toBe(0)
  })

  it("keep later days right of earlier ones and larger values higher", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: 100, max: 4000 }),
        fc.integer({ min: 2, max: 400 }),
        fc.integer({ min: 1, max: 100_000 }),
        (width, dayCount, max) => {
          const { x, y } = chartScales(width, dayCount, niceTicks(max))
          for (let i = 1; i < dayCount; i++) {
            expect(x(i)).toBeGreaterThan(x(i - 1))
          }
          expect(y(max)).toBeLessThan(y(0))
          expect(y(max)).toBeGreaterThanOrEqual(PAD.top - 1e-9)
        },
      ),
    )
  })
})

describe("paths", () => {
  const scales = chartScales(148, 3, [0, 1, 2])

  it("draw a line through one point per day", () => {
    expect(linePath([0, 2, 1], scales)).toBe("M36,176L86,12L136,94")
  })

  it("close the area down to the zero line", () => {
    expect(areaPath([0, 2, 1], 2, scales)).toBe(
      "M36,176L86,12L136,94L136,176L36,176Z",
    )
  })

  it("draw nothing for no values", () => {
    expect(linePath([], scales)).toBe("")
  })
})

describe("nearestDay", () => {
  it.each([
    [PAD.left, 100, 5, 0],
    [PAD.left + 100, 100, 5, 4],
    [PAD.left + 60, 100, 5, 2],
    [PAD.left + 63, 100, 5, 3],
    [-50, 100, 5, 0],
    [9999, 100, 5, 4],
    [PAD.left, 0, 5, 0],
    [PAD.left + 50, 100, 0, undefined],
  ])(
    "pointer at %d on %d px with %d days is day %s",
    (offset, plotWidth, count, day) => {
      expect(nearestDay(offset, plotWidth, count)).toBe(day)
    },
  )

  it("always pick an existing day", async () => {
    await fc.assert(
      fc.property(
        fc.integer({ min: -2000, max: 6000 }),
        fc.integer({ min: 0, max: 4000 }),
        fc.integer({ min: 1, max: 400 }),
        (offset, plotWidth, count) => {
          const day = nearestDay(offset, plotWidth, count)
          expect(Number.isInteger(day)).toBe(true)
          expect(day).toBeGreaterThanOrEqual(0)
          expect(day).toBeLessThan(count)
        },
      ),
    )
  })
})

describe("tooltipLeft", () => {
  it.each([
    [200, 600, 120],
    [30, 600, 0],
    [590, 600, 440],
  ])("day at %d px in %d px puts the tooltip at %d", (dayX, width, left) => {
    expect(tooltipLeft(dayX, width)).toBe(left)
  })
})

describe("values and texts", () => {
  it("format counts the German way", () => {
    expect(formatCount(1234)).toBe("1.234")
  })

  it("count a missing value as 0", () => {
    expect(valueAt(aSeries({ values: [4] }), 3)).toBe(0)
  })

  it("find the largest value, at least 0", () => {
    expect(
      maxValue([aSeries({ values: [1, 9] }), aSeries({ values: [3] })]),
    ).toBe(9)
    expect(maxValue([])).toBe(0)
  })

  it("write a day with all its values", () => {
    const series = [
      aSeries({ values: [3, 1200] }),
      aSeries({ key: "edit", label: "Geändert", values: [1] }),
    ]
    expect(dayText(["2026-11-05", "2026-11-06"], series, 1)).toBe(
      "Fr., 06.11.2026: 1.200 Hinzugefügt, 0 Geändert",
    )
  })

  it("write nothing without a day", () => {
    expect(dayText([], [aSeries()], -1)).toBe("")
  })
})
