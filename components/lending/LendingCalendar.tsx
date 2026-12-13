import { Calendar } from "@components/ui/calendar"
import {
  bonnDayOf,
  type DueWindow,
  isDueDay,
  LENDING_TIME_ZONE,
  noonOf,
} from "@/src/lib/lending"

/**
 * A lending's period in a calendar of Bonn days: from its first day to its
 * last, once that's chosen. Only the allowed days can be tapped; what a
 * tap means is up to onPick
 */
export function LendingCalendar({
  from,
  to,
  allowed,
  shownFirst,
  onPick,
}: {
  from: string | null
  to: string | null
  allowed: DueWindow
  /** The day whose month shows first */
  shownFirst: string
  onPick: (day: string) => void
}) {
  return (
    <Calendar
      mode="range"
      timeZone={LENDING_TIME_ZONE}
      noonSafe
      className="mx-auto"
      selected={
        from
          ? { from: noonOf(from), to: to ? noonOf(to) : undefined }
          : undefined
      }
      defaultMonth={noonOf(shownFirst)}
      startMonth={noonOf(allowed.firstDay)}
      endMonth={allowed.lastDay ? noonOf(allowed.lastDay) : undefined}
      disabled={(date) => !isDueDay(bonnDayOf(date), allowed)}
      // Taps go through onPick, which knows what a tap means; without
      // onSelect the calendar would keep a selection of its own
      onSelect={() => {}}
      onDayClick={(date, modifiers) => {
        if (!modifiers.disabled) onPick(bonnDayOf(date))
      }}
    />
  )
}
