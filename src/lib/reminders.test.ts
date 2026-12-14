import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { fromBonnInput } from "./lending"
import {
  digestKey,
  digestMail,
  type RemindedLending,
  reminderMails,
  remindersDue,
} from "./reminders"

const at = (bonn: string) => fromBonnInput(bonn) as Date

let nextId = 1
const aLending = (
  overrides: Partial<RemindedLending> = {},
): RemindedLending => {
  const id = nextId++
  return {
    id,
    item: { id: 100 + id, name: `Item ${id}` },
    startedAt: at("2026-12-10T10:00"),
    dueAt: at("2026-12-15T23:59"),
    email: "anna@example.org",
    borrower: "Anna",
    ...overrides,
  }
}

const BASE = "https://inventar.example.org"

describe("remindersDue (LEND-007)", () => {
  it.each([
    ["the day before the end, from 8", "2026-12-14T08:00", ["before"]],
    ["not before 8", "2026-12-14T07:59", []],
    ["not two days before", "2026-12-13T12:00", []],
    ["not on the day itself", "2026-12-15T09:00", []],
    ["overdue the day after", "2026-12-16T08:30", ["overdue"]],
    ["overdue a week later", "2026-12-22T20:00", ["overdue"]],
  ])("%s", (_, now, kinds) => {
    expect(remindersDue([aLending()], at(now)).map((r) => r.kind)).toEqual(
      kinds,
    )
  })

  it("keys: once before, once a day while overdue", () => {
    const lending = aLending()
    const key = (now: string) =>
      remindersDue([lending], at(now)).map((r) => r.key)
    expect(key("2026-12-14T08:00")).toEqual(key("2026-12-14T21:00"))
    expect(key("2026-12-16T08:00")).not.toEqual(key("2026-12-17T08:00"))
    expect(key("2026-12-16T08:00")).toEqual(key("2026-12-16T23:00"))
  })

  it.each([
    [
      "lent less than a day ago",
      { startedAt: at("2026-12-14T09:00"), dueAt: at("2026-12-15T12:00") },
      "2026-12-14T18:00",
    ],
    ["no email, e.g. a phone number", { email: null }, "2026-12-14T09:00"],
    [
      "announced, not started",
      { startedAt: at("2026-12-20T10:00"), dueAt: at("2026-12-20T20:00") },
      "2026-12-19T09:00",
    ],
  ])("none: %s", (_, overrides, now) => {
    expect(remindersDue([aLending(overrides)], at(now))).toEqual([])
  })

  it("across the change to summer time: 8 o'clock Bonn time", () => {
    const lending = aLending({
      startedAt: at("2027-03-20T10:00"),
      dueAt: at("2027-03-29T12:00"),
    })
    // 28.03.2027 is the change; 07:30 summer time is 05:30 UTC
    expect(remindersDue([lending], at("2027-03-28T07:30"))).toEqual([])
    expect(remindersDue([lending], at("2027-03-28T08:00"))).toHaveLength(1)
  })
})

describe("digestKey", () => {
  it("one per day, from 8", () => {
    expect(digestKey(at("2026-12-14T07:00"))).toBeNull()
    expect(digestKey(at("2026-12-14T08:00"))).toBe("digest:2026-12-14")
    expect(digestKey(at("2026-12-14T23:00"))).toBe("digest:2026-12-14")
  })
})

describe("reminderMails", () => {
  const now = at("2026-12-16T09:00")

  it("one email per borrower and kind, listing all their items", () => {
    const anna = [aLending(), aLending()]
    const ben = aLending({ email: "ben@example.org" })
    const mails = reminderMails(remindersDue([...anna, ben], now), BASE).map(
      ({ mail }) => mail,
    )
    expect(mails.map(({ to }) => to)).toEqual([
      "anna@example.org",
      "ben@example.org",
    ])
    const toAnna = defined(mails[0], "mail to Anna")
    const toBen = defined(mails[1], "mail to Ben")
    expect(toAnna.subject).toBe(
      "Überfällig: 2 ausgeliehene Sachen bitte zurückbringen",
    )
    for (const { item } of anna) {
      expect(toAnna.text).toContain(`${BASE}/i/${item.id}`)
    }
    expect(toBen.subject).toBe(
      `Überfällig: „${ben.item.name}“ bitte zurückbringen`,
    )
  })

  it("the reminder before the end", () => {
    const lending = aLending({ item: { id: 7, name: "Beamer" } })
    const [reminder] = reminderMails(
      remindersDue([lending], at("2026-12-14T08:00")),
      BASE,
    )
    const { mail, keys } = defined(reminder, "reminder")
    expect(keys).toEqual([`before:${lending.id}`])
    expect(mail).toEqual({
      to: "anna@example.org",
      subject: "Erinnerung: „Beamer“ morgen zurückbringen",
      text: `Hallo,

morgen endet deine Ausleihe im Makerspace Bonn:

- Beamer, bis 15.12.2026, 23:59 Uhr
  ${BASE}/i/7

Bitte bring es rechtzeitig zurück. Brauchst du länger, sag einer der Personen Bescheid, die die Ausleihen betreuen.

Makerspace Bonn Inventar
`,
    })
  })
})

describe("digestMail", () => {
  it("lists every overdue lending with who has it", () => {
    const mail = digestMail(
      [
        aLending({ item: { id: 7, name: "Beamer" }, borrower: "Anna" }),
        aLending({
          item: { id: 8, name: "Leinwand" },
          borrower: "Kita Nord (extern)",
          email: null,
        }),
      ],
      BASE,
    )
    expect(mail.subject).toBe("Überfällig: 2 Ausleihen")
    expect(mail.text).toContain(
      `- Beamer: bei Anna, seit 15.12.2026, 23:59 Uhr\n  ${BASE}/i/7`,
    )
    expect(mail.text).toContain("Leinwand: bei Kita Nord (extern)")
    expect(mail.text).toContain(`${BASE}/lendings/all`)
  })
})
