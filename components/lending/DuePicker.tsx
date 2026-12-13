import { Calendar } from "@components/ui/calendar"
import { Input } from "@components/ui/input"
import { Label } from "@components/ui/label"
import { type ReactNode, useId, useState } from "react"
import {
  clampDueTime,
  type DueWindow,
  dueTimes,
  isDueDay,
  LENDING_TIME_ZONE,
  noonOf,
  toBonnInput,
} from "@/src/lib/lending"

/** A lending's end as the picker holds it: a Bonn day and a time */
export type DueValue = { day: string; time: string }

const bonnDay = (date: Date) => toBonnInput(date).slice(0, 10)

/** A chosen day and time as a datetime-local value, meant in Bonn */
export const inputOf = ({ day, time }: DueValue) => `${day}T${time}`

/** The time a return day starts with, moved into what the day allows */
const RETURN_TIME = "23:59"

/**
 * What a DuePicker holds: the chosen day and time, none at first if so,
 * and the error shown below them until something is chosen again
 */
export function usePicked(initial: () => DueValue | null) {
  const [value, setValue] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const onChange = (next: DueValue) => {
    setValue(next)
    setError(null)
  }
  return { value, onChange, error, setError }
}

/**
 * When a lending from now ends: a calendar offering only the allowed days
 * (LEND-002), and once a day is tapped, a time limited on the first and
 * last of them
 */
export function DuePicker({
  allowed,
  value,
  onChange,
  hint,
  error,
  startDay,
}: {
  allowed: DueWindow
  /** null: no end chosen yet */
  value: DueValue | null
  onChange: (value: DueValue) => void
  /** Below the calendar, e.g. the item's maximum period */
  hint?: ReactNode
  error: string | null
  /** The day the lending starts, shown with the end as one period */
  startDay?: string
}) {
  const timeId = useId()
  const errorId = useId()

  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Zurück am</legend>
        {/* From now: today shows as the start, taps pick the end */}
        <Calendar
          mode="range"
          timeZone={LENDING_TIME_ZONE}
          noonSafe
          className="mx-auto"
          selected={{
            from: noonOf(startDay ?? value?.day ?? allowed.firstDay),
            to: value ? noonOf(value.day) : undefined,
          }}
          defaultMonth={noonOf(value?.day ?? allowed.firstDay)}
          startMonth={noonOf(allowed.firstDay)}
          endMonth={allowed.lastDay ? noonOf(allowed.lastDay) : undefined}
          disabled={(date) => !isDueDay(bonnDay(date), allowed)}
          // Taps only move the end; without onSelect the calendar would keep
          // a selection of its own
          onSelect={() => {}}
          onDayClick={(date, modifiers) => {
            if (modifiers.disabled) return
            const day = bonnDay(date)
            const time = value?.time ?? RETURN_TIME
            onChange({ day, time: clampDueTime(day, time, allowed) })
          }}
        />
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </fieldset>
      {value && (
        <div className="grid gap-2">
          <Label htmlFor={timeId}>Uhrzeit</Label>
          <Input
            id={timeId}
            type="time"
            required
            className="w-32"
            min={dueTimes(value.day, allowed).min ?? undefined}
            max={dueTimes(value.day, allowed).max ?? undefined}
            value={value.time}
            aria-invalid={error !== null}
            aria-describedby={error ? errorId : undefined}
            onChange={(e) => onChange({ ...value, time: e.target.value })}
          />
        </div>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  )
}
