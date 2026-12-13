import type { DueValue } from "@components/lending/DuePicker"
import { Calendar } from "@components/ui/calendar"
import { Input } from "@components/ui/input"
import { Label } from "@components/ui/label"
import { type ReactNode, useId } from "react"
import {
  clampDueTime,
  type DueWindow,
  dueTimes,
  isDueDay,
  LENDING_TIME_ZONE,
  noonOf,
  toBonnInput,
} from "@/src/lib/lending"

/** A lending planned for later, as far as it's chosen yet */
export type Period = { start: DueValue | null; due: DueValue | null }

const bonnDay = (date: Date) => toBonnInput(date).slice(0, 10)

/** The times a day starts with, moved into what it allows */
const PICKUP_TIME = "10:00"
const RETURN_TIME = "23:59"

/**
 * A lending announced for later (LEND-004) in one calendar: nothing is
 * chosen at first; the first tap picks the day of pickup, the next the day
 * it comes back. Each tap offers only the days that can be chosen then; a
 * tap after both starts over. Below, a time for each chosen day
 */
export function PeriodPicker({
  startAllowed,
  dueAllowed,
  value,
  onChange,
  hint,
  error,
}: {
  startAllowed: DueWindow
  /** The days the lending can end on, from the start chosen */
  dueAllowed: DueWindow | null
  value: Period
  onChange: (value: Period) => void
  hint?: ReactNode
  error: string | null
}) {
  const startTimeId = useId()
  const dueTimeId = useId()
  const { start, due } = value
  const pickingDue = start !== null && due === null && dueAllowed !== null
  const allowed = pickingDue ? dueAllowed : startAllowed

  const pick = (day: string) => {
    if (pickingDue) {
      onChange({
        start,
        due: { day, time: clampDueTime(day, RETURN_TIME, dueAllowed) },
      })
    } else {
      onChange({
        start: { day, time: clampDueTime(day, PICKUP_TIME, startAllowed) },
        due: null,
      })
    }
  }

  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Abholen und zurück</legend>
        <p aria-live="polite" className="text-sm font-medium">
          {pickingDue
            ? "Tippe jetzt auf den Tag der Rückgabe."
            : start && due
              ? "Zum Ändern wieder auf den Tag der Abholung tippen."
              : "Tippe auf den Tag der Abholung."}
        </p>
        <Calendar
          mode="range"
          timeZone={LENDING_TIME_ZONE}
          noonSafe
          className="mx-auto"
          selected={
            start
              ? {
                  from: noonOf(start.day),
                  to: due ? noonOf(due.day) : undefined,
                }
              : undefined
          }
          defaultMonth={noonOf(startAllowed.firstDay)}
          startMonth={noonOf(startAllowed.firstDay)}
          disabled={(date) => !isDueDay(bonnDay(date), allowed)}
          // Taps go through pick(), which knows which day is next; without
          // onSelect the calendar would keep a selection of its own
          onSelect={() => {}}
          onDayClick={(date, modifiers) => {
            if (!modifiers.disabled) pick(bonnDay(date))
          }}
        />
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </fieldset>
      {start && (
        <div className="flex flex-wrap gap-4">
          <div className="grid gap-2">
            <Label htmlFor={startTimeId}>Uhrzeit der Abholung</Label>
            <Input
              id={startTimeId}
              type="time"
              required
              className="w-32"
              min={dueTimes(start.day, startAllowed).min ?? undefined}
              value={start.time}
              onChange={(e) =>
                onChange({ start: { ...start, time: e.target.value }, due })
              }
            />
          </div>
          {due && dueAllowed && (
            <div className="grid gap-2">
              <Label htmlFor={dueTimeId}>Uhrzeit der Rückgabe</Label>
              <Input
                id={dueTimeId}
                type="time"
                required
                className="w-32"
                min={dueTimes(due.day, dueAllowed).min ?? undefined}
                max={dueTimes(due.day, dueAllowed).max ?? undefined}
                value={due.time}
                onChange={(e) =>
                  onChange({ start, due: { ...due, time: e.target.value } })
                }
              />
            </div>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  )
}
