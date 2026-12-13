// Sends the reminders for returns that are due (LEND-007), each once.
// The storage and the mailer are passed in, so the job is tested with fakes

import { log } from "./log"
import {
  digestKey,
  digestMail,
  type Mail,
  type RemindedLending,
  reminderMails,
  remindersDue,
} from "./reminders"

export type Mailer = { send: (mail: Mail) => Promise<void> }

export type ReminderStore = {
  openLendings: () => Promise<RemindedLending[]>
  /** Where lending admins read email */
  lendingAdminEmails: () => Promise<string[]>
  /** Marks a key as sent; false when it already was */
  claim: (key: string, now: Date) => Promise<boolean>
  /** Takes the mark back after sending failed, so the next run tries again */
  release: (key: string) => Promise<void>
}

/** The emails sent. Keys are claimed before sending, so a run never doubles */
export async function sendReminders({
  store,
  mailer,
  baseUrl,
  now,
}: {
  store: ReminderStore
  mailer: Mailer
  baseUrl: string
  now: Date
}): Promise<number> {
  const lendings = await store.openLendings()
  const claimed = []
  for (const reminder of remindersDue(lendings, now)) {
    if (await store.claim(reminder.key, now)) claimed.push(reminder)
  }
  let sent = 0
  for (const { mail, keys } of reminderMails(claimed, baseUrl)) {
    sent += await sendOrRelease(mailer, store, mail, keys)
  }
  sent += await sendDigest({ store, mailer, baseUrl, now, lendings })
  return sent
}

async function sendDigest({
  store,
  mailer,
  baseUrl,
  now,
  lendings,
}: {
  store: ReminderStore
  mailer: Mailer
  baseUrl: string
  now: Date
  lendings: RemindedLending[]
}): Promise<number> {
  const key = digestKey(now)
  const overdue = lendings.filter(
    ({ startedAt, dueAt }) => startedAt <= now && dueAt < now,
  )
  if (!key || overdue.length === 0) return 0
  const admins = await store.lendingAdminEmails()
  if (admins.length === 0 || !(await store.claim(key, now))) return 0
  const { subject, text } = digestMail(overdue, baseUrl)
  let sent = 0
  for (const to of admins) {
    try {
      await mailer.send({ to, subject, text })
      sent++
    } catch (error) {
      // The others still get it; this one misses today's overview
      log.error("Sending the overdue overview failed", { error })
    }
  }
  return sent
}

async function sendOrRelease(
  mailer: Mailer,
  store: ReminderStore,
  mail: Mail,
  keys: string[],
): Promise<number> {
  try {
    await mailer.send(mail)
    return 1
  } catch (error) {
    log.error("Sending a reminder failed", { error, keys })
    for (const key of keys) await store.release(key)
    return 0
  }
}
