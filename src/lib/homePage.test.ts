import { describe, expect, it } from "vitest"
import { helpReason, lendingCounts } from "./homePage"

// 2026-12-14 15:00 in Bonn (CET, UTC+1)
const now = new Date("2026-12-14T14:00:00Z")
const at = (iso: string) => new Date(iso)
const lending = (startedAt: string, dueAt: string) => ({
  startedAt: at(startedAt),
  dueAt: at(dueAt),
})

describe("lendingCounts", () => {
  it("counts nothing without lendings", () => {
    expect(lendingCounts([], now)).toEqual({ overdue: 0, dueToday: 0 })
  })

  it.each([
    ["overdue since yesterday", "2026-12-10T09:00Z", "2026-12-13T22:59Z", 1, 0],
    [
      "overdue since this morning",
      "2026-12-10T09:00Z",
      "2026-12-14T08:00Z",
      1,
      0,
    ],
    ["due tonight in Bonn", "2026-12-10T09:00Z", "2026-12-14T22:59Z", 0, 1],
    [
      "due after midnight in Bonn",
      "2026-12-10T09:00Z",
      "2026-12-14T23:30Z",
      0,
      0,
    ],
    ["due tomorrow", "2026-12-10T09:00Z", "2026-12-15T22:59Z", 0, 0],
    ["announced, due today", "2026-12-14T16:00Z", "2026-12-14T22:59Z", 0, 0],
  ])("%s", (_, startedAt, dueAt, overdue, dueToday) => {
    expect(lendingCounts([lending(startedAt, dueAt)], now)).toEqual({
      overdue,
      dueToday,
    })
  })

  it("adds up several lendings", () => {
    const lendings = [
      lending("2026-12-01T09:00Z", "2026-12-02T22:59Z"),
      lending("2026-12-05T09:00Z", "2026-12-12T22:59Z"),
      lending("2026-12-13T09:00Z", "2026-12-14T20:00Z"),
    ]
    expect(lendingCounts(lendings, now)).toEqual({ overdue: 2, dueToday: 1 })
  })
})

describe("helpReason", () => {
  it.each([
    [{ imagePath: null, locationId: null }, "photo"],
    [{ imagePath: null, locationId: 4 }, "photo"],
    [{ imagePath: "a.jpg", locationId: null }, "location"],
  ] as const)("%o lacks a %s", (item, reason) => {
    expect(helpReason(item)).toBe(reason)
  })
})
