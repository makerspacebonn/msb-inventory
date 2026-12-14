import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { defined } from "@/src/test/defined"
import { fromBonnInput } from "./lending"
import { log } from "./log"
import { type Mailer, type ReminderStore, sendReminders } from "./reminderJob"
import type { Mail, RemindedLending } from "./reminders"

const at = (bonn: string) => fromBonnInput(bonn) as Date
const BASE = "https://inventar.example.org"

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

/** An in-memory store and a mailer that records, or fails for some */
function setUp(
  lendings: RemindedLending[],
  { admins = ["admin@example.org"], failFor = [] as string[] } = {},
) {
  const sent = new Set<string>()
  const mails: Mail[] = []
  const store: ReminderStore = {
    openLendings: async () => lendings,
    lendingAdminEmails: async () => admins,
    claim: async (key) => !sent.has(key) && !!sent.add(key),
    release: async (key) => {
      sent.delete(key)
    },
  }
  const mailer: Mailer = {
    send: async (mail) => {
      if (failFor.includes(mail.to)) throw new Error("SMTP down")
      mails.push(mail)
    },
  }
  const run = (now: string) =>
    sendReminders({ store, mailer, baseUrl: BASE, now: at(now) })
  return { run, mails, sent }
}

describe("sendReminders (LEND-007)", () => {
  beforeEach(() => {
    vi.spyOn(log, "error").mockImplementation(() => {})
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("sends each reminder once: a second run the same day sends nothing", async () => {
    const { run, mails } = setUp([aLending()])
    expect(await run("2026-12-14T08:05")).toBe(1)
    expect(await run("2026-12-14T09:05")).toBe(0)
    expect(mails.map(({ subject }) => subject)).toEqual([
      expect.stringMatching(/^Erinnerung/),
    ])
  })

  it("while overdue: the borrower every day, and one overview for the admins", async () => {
    const { run, mails } = setUp([aLending()], {
      admins: ["a@example.org", "b@example.org"],
    })
    expect(await run("2026-12-16T08:00")).toBe(3)
    expect(await run("2026-12-16T12:00")).toBe(0)
    expect(await run("2026-12-17T08:00")).toBe(3)
    expect(mails.map(({ to }) => to)).toEqual([
      "anna@example.org",
      "a@example.org",
      "b@example.org",
      "anna@example.org",
      "a@example.org",
      "b@example.org",
    ])
  })

  it("the overview also lists those without an email", async () => {
    const { run, mails } = setUp([
      aLending({ email: null, borrower: "Kita Nord (extern)" }),
    ])
    expect(await run("2026-12-16T08:00")).toBe(1)
    const overview = defined(mails[0], "overview mail")
    expect(overview.to).toBe("admin@example.org")
    expect(overview.text).toContain("Kita Nord (extern)")
  })

  it("nothing overdue: no overview", async () => {
    const { run, mails } = setUp([aLending({ dueAt: at("2026-12-30T12:00") })])
    await run("2026-12-16T08:00")
    expect(mails).toEqual([])
  })

  it("tries again on the next run when sending failed", async () => {
    const lending = aLending()
    const failing = setUp([lending], { failFor: ["anna@example.org"] })
    expect(await failing.run("2026-12-14T08:00")).toBe(0)
    expect(failing.sent.has(`before:${lending.id}`)).toBe(false)
    expect(log.error).toHaveBeenCalled()
  })
})
