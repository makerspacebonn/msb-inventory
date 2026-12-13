// Reminders for returns (LEND-007): who gets which email when. Pure rules;
// src/lib/reminderJob.ts sends them

import { formatMoment } from "./formatMoment"
import { addDays, bonnDayOf, toBonnInput } from "./lending"

/** Reminders go out from this hour on, Bonn time, not at night */
export const REMIND_FROM_HOUR = 8

const DAY = 24 * 60 * 60 * 1000

/** An open lending as the reminders see it */
export type RemindedLending = {
  id: number
  item: { id: number; name: string }
  startedAt: Date
  dueAt: Date
  /** Where the borrower reads email; none for a phone number */
  email: string | null
  /** For lending admins: who has it */
  borrower: string
}

export type ReminderKind = "before" | "overdue"

export type Reminder = {
  kind: ReminderKind
  /** Sent once per key: once before the end, once a day while overdue */
  key: string
  lending: RemindedLending
}

/** An email to send */
export type Mail = { to: string; subject: string; text: string }

const awake = (now: Date) =>
  Number(toBonnInput(now).slice(11, 13)) >= REMIND_FROM_HOUR

/**
 * The reminders due now: the day before the end, for lendings that ran a
 * day at least (a short one was just agreed on); every day while overdue.
 * None before REMIND_FROM_HOUR, and none for those without an email
 */
export function remindersDue(
  lendings: RemindedLending[],
  now: Date,
): Reminder[] {
  if (!awake(now)) return []
  const today = bonnDayOf(now)
  return lendings.flatMap((lending): Reminder[] => {
    const { id, startedAt, dueAt, email } = lending
    if (!email || startedAt > now) return []
    if (dueAt < now) {
      return [{ kind: "overdue", key: `overdue:${id}:${today}`, lending }]
    }
    const dueTomorrow = bonnDayOf(dueAt) === addDays(today, 1)
    const ranADay = now.getTime() - startedAt.getTime() >= DAY
    return dueTomorrow && ranADay
      ? [{ kind: "before", key: `before:${id}`, lending }]
      : []
  })
}

/** The key of today's overview for lending admins, once they're awake */
export function digestKey(now: Date): string | null {
  return awake(now) ? `digest:${bonnDayOf(now)}` : null
}

const itemLine = (lending: RemindedLending, baseUrl: string) =>
  `- ${lending.item.name}, bis ${formatMoment(lending.dueAt)} Uhr\n  ${baseUrl}/i/${lending.item.id}`

/** An email reminding a borrower, with the keys of the reminders in it */
export type ReminderMail = { mail: Mail; keys: string[] }

/**
 * One email per borrower and kind, with all their items: several lent
 * together come back together
 */
export function reminderMails(
  reminders: Reminder[],
  baseUrl: string,
): ReminderMail[] {
  const byMail = new Map<string, Reminder[]>()
  for (const reminder of reminders) {
    const to = reminder.lending.email
    if (!to) continue
    const key = `${reminder.kind} ${to}`
    byMail.set(key, [...(byMail.get(key) ?? []), reminder])
  }
  return [...byMail.values()].map((group) => {
    const { kind, lending } = group[0]
    const lendings = group.map((reminder) => reminder.lending)
    const what =
      lendings.length === 1
        ? `„${lending.item.name}“`
        : `${lendings.length} ausgeliehene Sachen`
    const list = lendings.map((one) => itemLine(one, baseUrl)).join("\n")
    const [subject, intro, ask] =
      kind === "before"
        ? [
            `Erinnerung: ${what} morgen zurückbringen`,
            "morgen endet deine Ausleihe im Makerspace Bonn:",
            "Bitte bring es rechtzeitig zurück. Brauchst du länger, sag einer der Personen Bescheid, die die Ausleihen betreuen.",
          ]
        : [
            `Überfällig: ${what} bitte zurückbringen`,
            "deine Ausleihe im Makerspace Bonn ist abgelaufen:",
            "Bitte bring es so bald wie möglich zurück, andere warten vielleicht darauf. Wenn du es schon zurückgebracht hast, trag die Rückgabe auf der Seite des Items ein.",
          ]
    return {
      mail: {
        to: lending.email as string,
        subject,
        text: `Hallo,\n\n${intro}\n\n${list}\n\n${ask}\n\nMakerspace Bonn Inventar\n`,
      },
      keys: group.map(({ key }) => key),
    }
  })
}

/** The overview of everything overdue, for lending admins */
export function digestMail(
  overdue: RemindedLending[],
  baseUrl: string,
): { subject: string; text: string } {
  const lines = overdue
    .map(
      (lending) =>
        `- ${lending.item.name}: bei ${lending.borrower}, seit ${formatMoment(lending.dueAt)} Uhr\n  ${baseUrl}/i/${lending.item.id}`,
    )
    .join("\n")
  const count =
    overdue.length === 1 ? "1 Ausleihe" : `${overdue.length} Ausleihen`
  return {
    subject: `Überfällig: ${count}`,
    text: `Hallo,\n\ndiese Ausleihen sind überfällig:\n\n${lines}\n\nAlle Ausleihen: ${baseUrl}/lendings/all\n\nMakerspace Bonn Inventar\n`,
  }
}
