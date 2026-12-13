import { describe, expect, it } from "vitest"
import {
  checkDue,
  defaultDueInput,
  dueLine,
  fromBonnInput,
  isOverdue,
  lentNotice,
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
    ["an evening in winter", "2026-12-13T20:00:00Z", "2026-12-14T18:00"],
    [
      "late at night, already the next day in Bonn",
      "2026-12-13T23:30:00Z",
      "2026-12-15T18:00",
    ],
    ["the day the clocks go back", "2026-10-24T10:00:00Z", "2026-10-25T18:00"],
  ])("%s", (_, now, expected) => {
    expect(defaultDueInput(new Date(now))).toBe(expected)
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
