import { formatMoment } from "../formatMoment"
import { isAnnounced, isOverdue } from "./overview"

/** "18.12.2026, 18:00 Uhr" */
function untilText(dueAt: Date): string {
  return `${formatMoment(dueAt)} Uhr`
}

/** "1 Tag", "14 Tage" */
export function daysText(days: number): string {
  return days === 1 ? "1 Tag" : `${days} Tage`
}

/** What the item page says about a lending (LEND-001) */
export function lentNotice(
  lending: { dueAt: Date; mine: boolean },
  now: Date,
): string {
  const until = untilText(lending.dueAt)
  const late = isOverdue(lending, now)
  if (lending.mine) {
    return late
      ? `Du hast es ausgeliehen. Es sollte seit ${until} zurück sein.`
      : `Du hast es ausgeliehen, bis ${until}.`
  }
  return late ? `Es sollte seit ${until} zurück sein.` : `Bis ${until}.`
}

/** When a lending ends, or for one announced when it is, in overviews */
export function lendingLine(
  lending: { startedAt: Date; dueAt: Date },
  now: Date,
): string {
  return isAnnounced(lending, now)
    ? `Angekündigt: ${periodText(lending.startedAt, lending.dueAt)}`
    : dueLine(lending.dueAt, now)
}

/** Until when a borrowed item is due, in the borrower's overview */
export function dueLine(dueAt: Date, now: Date): string {
  const until = untilText(dueAt)
  return isOverdue({ dueAt }, now)
    ? `Sollte seit ${until} zurück sein`
    : `Zurück bis ${until}`
}

/** "20.12.2026, 10:00 bis 22.12.2026, 18:00 Uhr" */
export function periodText(startedAt: Date, dueAt: Date): string {
  return `${formatMoment(startedAt)} bis ${formatMoment(dueAt)} Uhr`
}

/** "Für diese Zeit schon ausgeliehen: Beamer, Leinwand." */
export function blockedText(names: string[]): string {
  return `Für diese Zeit schon ausgeliehen: ${names.join(", ")}.`
}
