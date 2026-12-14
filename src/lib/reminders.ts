// Reminders for returns (LEND-007): who gets which email when. Pure rules;
// src/lib/reminderJob.ts sends them

import { bonnDay } from "./bonnTime"
import { formatMoment } from "./formatMoment"
import { addDays, isAnnounced, isOverdue, toBonnInput } from "./lending"
import { DAY } from "./schedule"

/** Reminders go out from this hour on, Bonn time, not at night */
export const REMIND_FROM_HOUR = 8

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

/** Under way and past its return */
export const isLate = (lending: RemindedLending, now: Date) =>
  !isAnnounced(lending, now) && isOverdue(lending, now)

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
  const today = bonnDay(now)
  return lendings.flatMap((lending): Reminder[] => {
    const { id, startedAt, dueAt, email } = lending
    if (!email || isAnnounced(lending, now)) return []
    if (isOverdue(lending, now)) {
      return [{ kind: "overdue", key: `overdue:${id}:${today}`, lending }]
    }
    const dueTomorrow = bonnDay(dueAt) === addDays(today, 1)
    const ranADay = now.getTime() - startedAt.getTime() >= DAY
    return dueTomorrow && ranADay
      ? [{ kind: "before", key: `before:${id}`, lending }]
      : []
  })
}

/** The key of today's overview for lending admins, once they're awake */
export function digestKey(now: Date): string | null {
  return awake(now) ? `digest:${bonnDay(now)}` : null
}

const itemUrl = (lending: RemindedLending, baseUrl: string) =>
  `${baseUrl}/i/${lending.item.id}`

/** The plain text of every email: greeting, body, signature */
const letter = (...paragraphs: string[]) =>
  ["Hallo,", ...paragraphs, "Makerspace Bonn Inventar\n"].join("\n\n")

/** Subject, opening and request of a borrower's email, per kind */
const BORROWER_TEXTS: Record<
  ReminderKind,
  (what: string) => [subject: string, intro: string, ask: string]
> = {
  before: (what) => [
    `Erinnerung: ${what} morgen zurückbringen`,
    "morgen endet deine Ausleihe im Makerspace Bonn:",
    "Bitte bring es rechtzeitig zurück. Brauchst du länger, sag einer der Personen Bescheid, die die Ausleihen betreuen.",
  ],
  overdue: (what) => [
    `Überfällig: ${what} bitte zurückbringen`,
    "deine Ausleihe im Makerspace Bonn ist abgelaufen:",
    "Bitte bring es so bald wie möglich zurück, andere warten vielleicht darauf. Wenn du es schon zurückgebracht hast, trag die Rückgabe auf der Seite des Items ein.",
  ],
}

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
  const groups = new Map<
    string,
    { to: string; kind: ReminderKind; reminders: Reminder[] }
  >()
  for (const reminder of reminders) {
    const to = reminder.lending.email
    if (!to) continue
    const key = `${reminder.kind} ${to}`
    const group = groups.get(key) ?? {
      to,
      kind: reminder.kind,
      reminders: [],
    }
    group.reminders.push(reminder)
    groups.set(key, group)
  }
  return [...groups.values()].map(({ to, kind, reminders: group }) => {
    const lendings = group.map((reminder) => reminder.lending)
    const [only] = lendings
    const what =
      only && lendings.length === 1
        ? `„${only.item.name}“`
        : `${lendings.length} ausgeliehene Sachen`
    const list = lendings
      .map(
        (lending) =>
          `- ${lending.item.name}, bis ${formatMoment(lending.dueAt)} Uhr\n  ${itemUrl(lending, baseUrl)}`,
      )
      .join("\n")
    const [subject, intro, ask] = BORROWER_TEXTS[kind](what)
    return {
      mail: { to, subject, text: letter(intro, list, ask) },
      keys: group.map(({ key }) => key),
    }
  })
}

/** The overview of everything overdue, for lending admins */
export function digestMail(
  overdue: RemindedLending[],
  baseUrl: string,
): Omit<Mail, "to"> {
  const lines = overdue
    .map(
      (lending) =>
        `- ${lending.item.name}: bei ${lending.borrower}, seit ${formatMoment(lending.dueAt)} Uhr\n  ${itemUrl(lending, baseUrl)}`,
    )
    .join("\n")
  const count =
    overdue.length === 1 ? "1 Ausleihe" : `${overdue.length} Ausleihen`
  return {
    subject: `Überfällig: ${count}`,
    text: letter(
      "diese Ausleihen sind überfällig:",
      lines,
      `Alle Ausleihen: ${baseUrl}/lendings/all`,
    ),
  }
}
