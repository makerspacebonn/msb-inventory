import { describe, expect, it } from "vitest"
import {
  blockedBy,
  blockedText,
  borrowerName,
  borrowerOf,
  busyDays,
  byUrgency,
  checkDue,
  checkLending,
  clampDueTime,
  contactHref,
  daysText,
  dueInWindow,
  dueLine,
  dueTimes,
  dueWindow,
  emailOf,
  fromBonnInput,
  groupTogether,
  isDueDay,
  isOverdue,
  lendingLine,
  lentNotice,
  nextBooking,
  noonOf,
  overlaps,
  startWindow,
  toBonnInput,
  together,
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

describe("announced lendings (LEND-004)", () => {
  const now = new Date("2026-12-13T12:00:00Z") // 13:00 in Bonn
  const at = (bonn: string) => fromBonnInput(bonn) as Date
  const booking = (from: string, to: string) => ({
    startedAt: at(from),
    dueAt: at(to),
  })

  describe("checkLending", () => {
    it.each([
      ["now, until next week", null, "2026-12-20T18:00", 7, true],
      [
        "later, a week from its start",
        "2026-12-20T10:00",
        "2026-12-27T23:59",
        7,
        true,
      ],
      [
        "later, a day over from its start",
        "2026-12-20T10:00",
        "2026-12-28T00:00",
        7,
        false,
      ],
      [
        "a start in the past",
        "2026-12-13T12:00",
        "2026-12-14T18:00",
        null,
        false,
      ],
      [
        "an end before the start",
        "2026-12-20T10:00",
        "2026-12-19T10:00",
        null,
        false,
      ],
    ])("%s", (_, start, due, maxDays, ok) => {
      expect(checkLending({ start, due }, now, maxDays).ok).toBe(ok)
    })

    it.each([
      [
        "2026-12-13T12:00",
        "2026-12-14T18:00",
        "Die Abholung muss in der Zukunft liegen.",
      ],
      [
        "2026-12-20T10:00",
        "2026-12-20T09:00",
        "Die Rückgabe muss nach der Abholung liegen.",
      ],
      ["", "2026-12-20T09:00", "Bitte Datum und Uhrzeit der Abholung angeben."],
    ])("says why: %s to %s", (start, due, error) => {
      expect(checkLending({ start, due }, now, null)).toEqual({
        ok: false,
        error,
      })
    })

    it("from now starts now", () => {
      expect(
        checkLending({ start: null, due: "2026-12-14T18:00" }, now, 7),
      ).toEqual({
        ok: true,
        startAt: now,
        dueAt: at("2026-12-14T18:00"),
      })
    })
  })

  describe("overlaps", () => {
    const taken = [booking("2026-12-20T10:00", "2026-12-22T18:00")]
    it.each([
      ["before", "2026-12-15T10:00", "2026-12-18T10:00", false],
      ["ending as it starts", "2026-12-18T10:00", "2026-12-20T10:00", false],
      ["starting as it ends", "2026-12-22T18:00", "2026-12-24T10:00", false],
      ["into its start", "2026-12-19T10:00", "2026-12-20T11:00", true],
      ["within it", "2026-12-21T10:00", "2026-12-21T12:00", true],
      ["around it", "2026-12-19T10:00", "2026-12-23T10:00", true],
    ])("%s", (_, from, to, expected) => {
      expect(overlaps(taken, { startAt: at(from), dueAt: at(to) }, now)).toBe(
        expected,
      )
    })

    it("an overdue lending keeps the item now, not later", () => {
      const overdue = [booking("2026-12-01T10:00", "2026-12-10T18:00")]
      const wanted = (from: Date, to: string) => ({
        startAt: from,
        dueAt: at(to),
      })
      expect(overlaps(overdue, wanted(now, "2026-12-14T18:00"), now)).toBe(true)
      expect(
        overlaps(
          overdue,
          wanted(at("2026-12-20T10:00"), "2026-12-21T18:00"),
          now,
        ),
      ).toBe(false)
    })
  })

  it("nextBooking: the earliest start after a moment", () => {
    const taken = [
      booking("2026-12-27T10:00", "2026-12-28T10:00"),
      booking("2026-12-01T10:00", "2026-12-14T10:00"),
      booking("2026-12-20T10:00", "2026-12-22T18:00"),
    ]
    expect(nextBooking(taken, now)).toEqual(at("2026-12-20T10:00"))
    expect(nextBooking(taken, at("2026-12-29T10:00"))).toBeNull()
  })

  it.each([
    ["one day", "2026-12-20T10:00", "2026-12-20T18:00", []],
    ["over a night", "2026-12-20T10:00", "2026-12-21T18:00", []],
    [
      "over days",
      "2026-12-20T10:00",
      "2026-12-23T18:00",
      ["2026-12-21", "2026-12-22"],
    ],
  ])("busyDays, %s: the days in between", (_, from, to, days) => {
    expect(busyDays([booking(from, to)], now)).toEqual(days)
  })

  it("a later start can't be on a day booked whole", () => {
    const allowed = startWindow(now, [
      booking("2026-12-14T10:00", "2026-12-16T18:00"),
    ])
    expect(isDueDay("2026-12-14", allowed)).toBe(true)
    expect(isDueDay("2026-12-15", allowed)).toBe(false)
    expect(isDueDay("2026-12-16", allowed)).toBe(true)
  })

  it("the end can't reach into the next booking", () => {
    const allowed = dueWindow(at("2026-12-14T10:00"), 7, at("2026-12-17T09:00"))
    expect(allowed.lastDay).toBe("2026-12-17")
    expect(allowed.lastTime).toBe("09:00")
    // The item's limit, when that's sooner
    expect(
      dueWindow(at("2026-12-14T10:00"), 1, at("2026-12-20T09:00")).lastDay,
    ).toBe("2026-12-15")
  })
})

describe("overviews with announced lendings (LEND-004)", () => {
  const now = new Date("2026-12-13T12:00:00Z")
  const lending = (name: string, start: string, due: string) => ({
    name,
    startedAt: new Date(start),
    dueAt: new Date(due),
  })

  it("byUrgency: under way by end, then announced by start", () => {
    const sorted = byUrgency(
      [
        lending("later announced", "2026-12-25T10:00Z", "2026-12-26T10:00Z"),
        lending("due later", "2026-12-01T10:00Z", "2026-12-20T10:00Z"),
        lending("sooner announced", "2026-12-15T10:00Z", "2026-12-30T10:00Z"),
        lending("overdue", "2026-12-01T10:00Z", "2026-12-10T10:00Z"),
      ],
      now,
    )
    expect(sorted.map(({ name }) => name)).toEqual([
      "overdue",
      "due later",
      "sooner announced",
      "later announced",
    ])
  })

  it.each([
    [
      "announced",
      "2026-12-20T09:00Z",
      "2026-12-22T17:00Z",
      "Angekündigt: 20.12.2026, 10:00 bis 22.12.2026, 18:00 Uhr",
    ],
    [
      "under way",
      "2026-12-10T09:00Z",
      "2026-12-22T17:00Z",
      "Zurück bis 22.12.2026, 18:00 Uhr",
    ],
  ])("lendingLine, %s", (_, start, due, text) => {
    expect(lendingLine(lending("", start, due), now)).toBe(text)
  })
})

describe("borrowers (LEND-005)", () => {
  it.each([
    [
      "a member",
      {
        userName: "Kim",
        userEmail: "kim@example.org",
        externalName: null,
        externalContact: null,
      },
      { kind: "member", name: "Kim", email: "kim@example.org" },
    ],
    [
      "an external party",
      {
        userName: null,
        userEmail: null,
        externalName: "Repair Café",
        externalContact: "0228 123456",
      },
      { kind: "external", name: "Repair Café", contact: "0228 123456" },
    ],
  ])("borrowerOf: %s", (_, row, borrower) => {
    expect(borrowerOf(row)).toEqual(borrower)
  })

  it.each([
    ["an address", "info@repair.example", "mailto:info@repair.example"],
    ["a number", "+49 (228) 123-456", "tel:+49228123456"],
    ["a local number", "0228 / 123456", "tel:0228123456"],
    ["anything else", "über Kim", null],
    ["too short for a number", "12", null],
  ])("contactHref: %s", (_, contact, href) => {
    expect(contactHref(contact)).toBe(href)
  })
})

describe("several items together (LEND-006)", () => {
  const now = new Date("2026-12-13T12:00:00Z")
  const at = (bonn: string) => fromBonnInput(bonn) as Date
  const item = (
    name: string,
    maxLendingDays: number | null,
    bookings: [string, string][] = [],
  ) => ({
    id: name.length,
    name,
    lendable: true,
    maxLendingDays,
    bookings: bookings.map(([from, to]) => ({
      startedAt: at(from),
      dueAt: at(to),
    })),
  })

  it.each([
    ["the shortest limit", [item("a", 7), item("b", 2), item("c", null)], 2],
    ["no limit when none has one", [item("a", null), item("b", null)], null],
  ])("together: %s", (_, items, maxLendingDays) => {
    expect(together(items).maxLendingDays).toBe(maxLendingDays)
  })

  it("together: every booking of any of them", () => {
    const items = [
      item("a", 7, [["2026-12-20T10:00", "2026-12-21T10:00"]]),
      item("b", 7, [["2026-12-24T10:00", "2026-12-25T10:00"]]),
    ]
    expect(together(items).bookings).toHaveLength(2)
  })

  it("blockedBy: names the items taken in that time", () => {
    const items = [
      item("Beamer", 7, [["2026-12-20T10:00", "2026-12-21T10:00"]]),
      item("Leinwand", 7),
      item("Kabel", 7, [["2026-12-20T18:00", "2026-12-22T10:00"]]),
    ]
    const wanted = {
      startAt: at("2026-12-20T12:00"),
      dueAt: at("2026-12-20T20:00"),
    }
    expect(blockedBy(items, wanted, now)).toEqual(["Beamer", "Kabel"])
    expect(blockedText(["Beamer", "Kabel"])).toBe(
      "Für diese Zeit schon ausgeliehen: Beamer, Kabel.",
    )
  })
})

describe("groupTogether (LEND-006)", () => {
  const lending = (id: number, together: string | null = null) => ({
    id,
    together,
  })
  const ids = (groups: { id: number }[][]) =>
    groups.map((group) => group.map(({ id }) => id))

  it.each([
    ["none together", [lending(1), lending(2)], [[1], [2]]],
    [
      "together where the first of them is",
      [lending(1, "a"), lending(2), lending(3, "a"), lending(4, "b")],
      [[1, 3], [2], [4]],
    ],
    ["nothing", [], []],
  ])("%s", (_, lendings, groups) => {
    expect(ids(groupTogether(lendings))).toEqual(groups)
  })

  it("keeps every lending once", () => {
    const lendings = [lending(1, "a"), lending(2, "b"), lending(3, "a")]
    expect(groupTogether(lendings).flat()).toHaveLength(lendings.length)
  })
})

describe("borrowerName", () => {
  it.each([
    [{ kind: "member", name: "Anna", email: "a@x.de" }, "Anna"],
    [{ kind: "member", name: null, email: null }, "einem Konto ohne Namen"],
    [
      { kind: "external", name: "Kita Nord", contact: "0228 1" },
      "Kita Nord (extern)",
    ],
  ] as const)("%o", (borrower, name) => {
    expect(borrowerName(borrower)).toBe(name)
  })
})

describe("emailOf (LEND-007)", () => {
  it.each([
    [{ kind: "member", name: "Anna", email: "a@x.de" }, "a@x.de"],
    [{ kind: "member", name: "Anna", email: null }, null],
    [{ kind: "external", name: "Kita", contact: " kita@x.de " }, "kita@x.de"],
    [{ kind: "external", name: "Kita", contact: "0228 123456" }, null],
  ] as const)("%o", (borrower, email) => {
    expect(emailOf(borrower)).toBe(email)
  })
})
