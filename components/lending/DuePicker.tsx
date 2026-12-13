import { Calendar } from "@components/ui/calendar"
import { Input } from "@components/ui/input"
import { Label } from "@components/ui/label"
import { type ReactNode, useId, useState } from "react"
import {
  checkDue,
  clampDueTime,
  type DueWindow,
  dueTimes,
  dueWindow,
  isDueDay,
  LENDING_TIME_ZONE,
  noonOf,
  toBonnInput,
} from "@/src/lib/lending"

/** A lending's end as the picker holds it: a Bonn day and a time */
export type DueValue = { day: string; time: string }

const bonnDay = (date: Date) => toBonnInput(date).slice(0, 10)

/**
 * The state of a DuePicker: the days allowed from now on, the chosen end,
 * and its error. check() says whether the end may be saved, and shows why
 * not; the server checks again
 */
export function useDuePicker(
  maxDays: number | null,
  start: (allowed: DueWindow) => DueValue,
) {
  const [allowed] = useState(() => dueWindow(new Date(), maxDays))
  const [value, setValue] = useState(() => start(allowed))
  const [error, setError] = useState<string | null>(null)

  const check = () => {
    const due = `${value.day}T${value.time}`
    const result = checkDue(due, new Date(), maxDays)
    if (!result.ok) {
      setError(result.error)
      return null
    }
    return { due, dueAt: result.dueAt }
  }

  const onChange = (next: DueValue) => {
    setValue(next)
    setError(null)
  }
  return { picker: { allowed, value, onChange, error }, check }
}

/**
 * When a lending ends: a calendar offering only the allowed days
 * (LEND-002) and a time limited on the first and last of them
 */
export function DuePicker({
  allowed,
  value,
  onChange,
  hint,
  error,
}: {
  allowed: DueWindow
  value: DueValue
  onChange: (value: DueValue) => void
  /** Below the calendar, e.g. the item's maximum period */
  hint?: ReactNode
  error: string | null
}) {
  const timeId = useId()
  const errorId = useId()
  const times = dueTimes(value.day, allowed)

  return (
    <>
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Zurück am</legend>
        <Calendar
          mode="single"
          required
          timeZone={LENDING_TIME_ZONE}
          noonSafe
          className="mx-auto"
          selected={noonOf(value.day)}
          defaultMonth={noonOf(value.day)}
          startMonth={noonOf(allowed.firstDay)}
          endMonth={allowed.lastDay ? noonOf(allowed.lastDay) : undefined}
          disabled={(date) => !isDueDay(bonnDay(date), allowed)}
          onSelect={(date) => {
            const day = bonnDay(date)
            onChange({ day, time: clampDueTime(day, value.time, allowed) })
          }}
        />
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor={timeId}>Uhrzeit</Label>
        <Input
          id={timeId}
          type="time"
          required
          className="w-32"
          min={times.min ?? undefined}
          max={times.max ?? undefined}
          value={value.time}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => onChange({ ...value, time: e.target.value })}
        />
        {error && (
          <p id={errorId} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </>
  )
}
