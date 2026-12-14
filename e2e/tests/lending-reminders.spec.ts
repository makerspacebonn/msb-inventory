import { randomUUID } from "node:crypto"
import { expect, test } from "@playwright/test"
import { LendingTable } from "../../src/drizzle/schema"
import { fromBonnInput } from "../../src/lib/lending"
import { smtpMailer } from "../../src/lib/mailer"
import { sendReminders } from "../../src/lib/reminderJob"
import { ReminderRepository } from "../../src/repositories/ReminderRepository"
import { openDatabase } from "../fixtures/database"
import { theOne } from "../fixtures/defined"
import { bonnDay } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// Reminder emails for returns (LEND-007), from the real database through
// real SMTP to Mailpit. The hourly job is run here with a fixed time, so
// the test doesn't depend on the hour it runs at

const db = openDatabase()
const SMTP = process.env.E2E_SMTP_URL ?? ""
const MAILPIT = process.env.E2E_MAILPIT_URL ?? ""
const DAY = 24 * 60 * 60 * 1000

type Found = { ID: string; Subject: string }

async function mailsTo(address: string): Promise<Found[]> {
  const response = await fetch(
    `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
    { signal: AbortSignal.timeout(5000) },
  )
  const body = (await response.json()) as { messages: Found[] }
  return body.messages
}

async function textOf({ ID }: Found): Promise<string> {
  const response = await fetch(`${MAILPIT}/api/v1/message/${ID}`, {
    signal: AbortSignal.timeout(5000),
  })
  return ((await response.json()) as { Text: string }).Text
}

/** An external lending with its own email address, so the mails are ours */
async function lendExternally(
  name: string,
  startedAt: Date,
  dueAt: Date,
): Promise<{ email: string; itemId: number }> {
  const itemId = await addItem(name)
  const email = `kita-${randomUUID()}@example.org`
  await db.insert(LendingTable).values({
    itemId,
    externalName: "Kita Nord",
    externalContact: email,
    startedAt,
    dueAt,
  })
  return { email, itemId }
}

test.describe("Reminder emails", () => {
  test.skip(!SMTP || !MAILPIT, "needs Mailpit (docker-compose.e2e.yml)")

  test("the day before, then while overdue, each once; admins get an overview", async () => {
    const now = fromBonnInput(`${bonnDay(0)}T09:00`) as Date
    const send = () =>
      sendReminders({
        store: new ReminderRepository(db),
        mailer: smtpMailer(SMTP, "Inventar <inventar@example.org>"),
        baseUrl: "http://app-e2e:3000",
        now,
      })

    const soon = uniqueName("Beamer")
    const late = uniqueName("Leinwand")
    const dueTomorrow = await lendExternally(
      soon,
      new Date(now.getTime() - 3 * DAY),
      new Date(now.getTime() + DAY),
    )
    const overdue = await lendExternally(
      late,
      new Date(now.getTime() - 5 * DAY),
      new Date(now.getTime() - DAY),
    )

    await send()
    await expect
      .poll(async () => (await mailsTo(dueTomorrow.email)).length)
      .toBe(1)
    const before = theOne(await mailsTo(dueTomorrow.email), "reminder mail")
    expect(before.Subject).toBe(`Erinnerung: „${soon}“ morgen zurückbringen`)
    expect(await textOf(before)).toContain(
      `http://app-e2e:3000/i/${dueTomorrow.itemId}`,
    )

    await expect.poll(async () => (await mailsTo(overdue.email)).length).toBe(1)
    const late1 = theOne(await mailsTo(overdue.email), "overdue mail")
    expect(late1.Subject).toBe(`Überfällig: „${late}“ bitte zurückbringen`)

    // The overview for lending admins names who has it
    await expect
      .poll(async () => {
        const overviews = await mailsTo("e2e-admin@example.com")
        const texts = await Promise.all(overviews.map(textOf))
        return texts.some((text) =>
          text.includes(`${late}: bei Kita Nord (extern)`),
        )
      })
      .toBe(true)

    // Run again the same day: nothing new for these two
    // (send() returns once the SMTP server took them)
    await send()
    expect(await mailsTo(dueTomorrow.email)).toHaveLength(1)
    expect(await mailsTo(overdue.email)).toHaveLength(1)
  })
})
