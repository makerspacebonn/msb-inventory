import { describe, expect, it } from "vitest"
import {
  checkDue,
  clampDueTime,
  daysText,
  defaultDueInput,
  dueInWindow,
  dueLine,
  dueTimes,
  dueWindow,
  fromBonnInput,
  initialDue,
  isDueDay,
  isOverdue,
  lentNotice,
  noonOf,
  toBonnInput,
} from "./lending"

describe("fromBonnInput", () => {
  it.each([
    ["winter, UTC+1", "2026-12-14T18:00", "2026-12-14T17:00:00.000Z"],
    ["summer, UTC+2", "2026-07-01T09:30", "2026-07-01T07:30:00.000Z"],
    [
      "day before spring change",
      "2026-03-28T02:30",
      "2026-03-28T01:30:00.000Z",
    ],
    ["after spring change", "2026-03-29T03:00", "2026-03-29T01:00:00.000Z"],
    [
      "new year in Bonn, still old year in UTC",
      "2027-01-01T00:30",
      "2026-12-31T23:30:00.000Z",
    ],
  ])("%s", (_, input, utc) => {
    expect(fromBonnInput(input)?.toISOString()).toBe(utc)
  })

  it.each([
    ["skipped when clocks go forward", "2026-03-29T02:30"],
    ["no time", "2026-12-14"],
    ["not a date", "morgen"],
    ["no such day", "2026-02-30T10:00"],
    ["no such hour", "2026-12-14T24:00"],
  ])("refuses %s", (_, input) => {
    expect(fromBonnInput(input)).toBeNull()
  })

  it("takes a time that happens twice when clocks go back", () => {
    const moment = fromBonnInput("2026-10-25T02:30")
    expect(moment && toBonnInput(moment)).toBe("2026-10-25T02:30")
  })

  it("round-trips every hour of a year", () => {
    const start = Date.UTC(2026, 0, 1)
    for (let hour = 0; hour < 365 * 24; hour++) {
      const moment = new Date(start + hour * 3_600_000)
      const back = fromBonnInput(toBonnInput(moment))
      // The repeated hour in October maps to one of its two moments
      expect(back && toBonnInput(back)).toBe(toBonnInput(moment))
    }
  })
})

describe("defaultDueInput", () => {
  it.each([
    ["an evening in winter", "2026-12-13T20:00:00Z", "2026-12-20T23:59"],
    [
      "late at night, already the next day in Bonn",
      "2026-12-13T23:30:00Z",
      "2026-12-21T23:59",
    ],
    ["over the clock change", "2026-10-24T10:00:00Z", "2026-10-31T23:59"],
    ["over the new year", "2026-12-28T10:00:00Z", "2027-01-04T23:59"],
  ])("%s", (_, now, expected) => {
    expect(defaultDueInput(new Date(now))).toBe(expected)
  })
})

describe("initialDue", () => {
  const now = new Date("2026-12-13T12:00:00Z") // 13:00 in Bonn
  it.each([
    [
      "no limit: a week, end of day",
      null,
      { day: "2026-12-20", time: "23:59" },
    ],
    [
      "a limit of 14 days leaves the week",
      14,
      { day: "2026-12-20", time: "23:59" },
    ],
    ["7 days: the week to its end", 7, { day: "2026-12-20", time: "23:59" }],
    [
      "2 days: the end of the second day",
      2,
      { day: "2026-12-15", time: "23:59" },
    ],
  ])("%s", (_, maxDays, expected) => {
    expect(initialDue(now, dueWindow(now, maxDays))).toEqual(expected)
  })
})

describe("isOverdue", () => {
  const now = new Date("2026-12-13T12:00:00Z")
  it.each([
    ["due later", "2026-12-13T12:01:00Z", false],
    ["due now", "2026-12-13T12:00:00Z", false],
    ["due earlier", "2026-12-13T11:59:00Z", true],
  ])("%s", (_, due, expected) => {
    expect(isOverdue({ dueAt: new Date(due) }, now)).toBe(expected)
  })
})

describe("checkDue", () => {
  const now = new Date("2026-12-13T12:00:00Z") // 13:00 in Bonn
  it.each([
    [
      "later today",
      "2026-12-13T13:01",
      { ok: true, dueAt: new Date("2026-12-13T12:01:00Z") },
    ],
    [
      "right now",
      "2026-12-13T13:00",
      { ok: false, error: "Die Rückgabe muss in der Zukunft liegen." },
    ],
    [
      "yesterday",
      "2026-12-12T18:00",
      { ok: false, error: "Die Rückgabe muss in der Zukunft liegen." },
    ],
    ["empty", "", { ok: false, error: "Bitte Datum und Uhrzeit angeben." }],
  ])("%s", (_, value, expected) => {
    expect(checkDue(value, now)).toEqual(expected)
  })
})

describe("lentNotice and dueLine", () => {
  const now = new Date("2026-12-13T12:00:00Z")
  const later = new Date("2026-12-14T17:00:00Z") // 18:00 in Bonn
  const earlier = new Date("2026-12-12T17:00:00Z")

  it.each([
    [true, later, "Du hast es ausgeliehen, bis 14.12.2026, 18:00 Uhr."],
    [
      true,
      earlier,
      "Du hast es ausgeliehen. Es sollte seit 12.12.2026, 18:00 Uhr zurück sein.",
    ],
    [false, later, "Bis 14.12.2026, 18:00 Uhr."],
    [false, earlier, "Es sollte seit 12.12.2026, 18:00 Uhr zurück sein."],
  ])("notice, mine %s, due %s", (mine, dueAt, expected) => {
    expect(lentNotice({ mine, dueAt }, now)).toBe(expected)
  })

  it.each([
    [later, "Zurück bis 14.12.2026, 18:00 Uhr"],
    [earlier, "Sollte seit 12.12.2026, 18:00 Uhr zurück sein"],
  ])("overview, due %s", (dueAt, expected) => {
    expect(dueLine(dueAt, now)).toBe(expected)
  })
})

describe("checkDue with a maximum period (LEND-002)", () => {
  const now = new Date("2026-12-13T12:00:00Z") // 13:00 in Bonn
  it.each([
    ["no limit, far ahead", "2027-12-13T13:00", null, true],
    ["the end of the last day", "2026-12-20T23:59", 7, true],
    ["the day after", "2026-12-21T00:00", 7, false],
    ["one day allowed: until tomorrow night", "2026-12-14T23:59", 1, true],
  ])("%s", (_, value, maxDays, ok) => {
    expect(checkDue(value, now, maxDays).ok).toBe(ok)
  })

  it("says how long is allowed", () => {
    expect(checkDue("2027-01-13T13:00", now, 14)).toEqual({
      ok: false,
      error: "Dieses Item darf höchstens 14 Tage ausgeliehen werden.",
    })
  })

  it.each([
    [1, "1 Tag"],
    [14, "14 Tage"],
  ])("daysText(%i)", (days, expected) => {
    expect(daysText(days)).toBe(expected)
  })
})

describe("dueWindow and the days and times it allows (LEND-002)", () => {
  const now = new Date("2026-12-13T12:00:00Z") // 13:00 in Bonn
  const limited = dueWindow(now, 2)
  const open = dueWindow(now, null)

  it("runs from the next minute to the latest end", () => {
    expect(limited).toEqual({
      firstDay: "2026-12-13",
      lastDay: "2026-12-15",
      firstTime: "13:01",
      lastTime: "23:59",
    })
    expect(open.lastDay).toBeNull()
  })

  it.each([
    ["yesterday", "2026-12-12", false, false],
    ["today", "2026-12-13", true, true],
    ["the last day", "2026-12-15", true, true],
    ["after the last day", "2026-12-16", false, true],
    ["a year ahead", "2027-12-13", false, true],
  ])("%s", (_, day, withLimit, withoutLimit) => {
    expect(isDueDay(day, limited)).toBe(withLimit)
    expect(isDueDay(day, open)).toBe(withoutLimit)
  })

  it.each([
    ["today", "2026-12-13", { min: "13:01", max: null }],
    ["between", "2026-12-14", { min: null, max: null }],
    ["the last day", "2026-12-15", { min: null, max: "23:59" }],
  ])("times %s", (_, day, expected) => {
    expect(dueTimes(day, limited)).toEqual(expected)
  })

  it.each([
    ["too early today", "2026-12-13", "09:00", "13:01"],
    ["too early on the first day, at midnight", "2026-12-13", "00:00", "13:01"],
    ["fine", "2026-12-14", "18:00", "18:00"],
  ])("clamps %s", (_, day, time, expected) => {
    expect(clampDueTime(day, time, limited)).toBe(expected)
  })

  it("a lending allowed for one day lasts until tomorrow night", () => {
    const late = dueWindow(new Date("2026-12-13T22:30:00Z"), 1) // 23:30
    expect(late).toEqual({
      firstDay: "2026-12-13",
      lastDay: "2026-12-14",
      firstTime: "23:31",
      lastTime: "23:59",
    })
  })
})

describe("noonOf", () => {
  it.each([
    ["winter", "2026-12-14", "2026-12-14T11:00:00.000Z"],
    ["summer", "2026-07-01", "2026-07-01T10:00:00.000Z"],
  ])("%s", (_, day, utc) => {
    expect(noonOf(day)?.toISOString()).toBe(utc)
  })
})

describe("dueInWindow", () => {
  const now = new Date("2026-12-13T12:00:00Z") // 13:00 in Bonn
  const allowed = dueWindow(now, null)
  it.each([
    [
      "a later end stays",
      "2026-12-20T17:00:00Z",
      { day: "2026-12-20", time: "18:00" },
    ],
    [
      "later today stays",
      "2026-12-13T16:00:00Z",
      { day: "2026-12-13", time: "17:00" },
    ],
    [
      "earlier today: the next minute",
      "2026-12-13T08:00:00Z",
      { day: "2026-12-13", time: "13:01" },
    ],
    [
      "overdue since days: today at its time",
      "2026-12-01T17:00:00Z",
      { day: "2026-12-13", time: "18:00" },
    ],
  ])("%s", (_, due, expected) => {
    expect(dueInWindow(new Date(due), allowed)).toEqual(expected)
  })
})
