import { Button } from "@components/ui/button"
import { Calendar } from "@components/ui/calendar"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { Input } from "@components/ui/input"
import { Label } from "@components/ui/label"
import { useSaveAndReload } from "@components/useSaveAndReload"
import type { Item } from "@server/app/types"
import { type FormEvent, useId, useState } from "react"
import { lendItem } from "@/src/actions/lendingActions"
import { formatMoment } from "@/src/lib/formatMoment"
import {
  checkDue,
  clampDueTime,
  daysText,
  dueTimes,
  dueWindow,
  fromBonnInput,
  initialDue,
  isDueDay,
  LENDING_TIME_ZONE,
  toBonnInput,
} from "@/src/lib/lending"

/**
 * Borrowing an item now (LEND-001): until when, confirmed by the borrower.
 * Times are Bonn time, whatever the device's time zone
 */
export function LendDialog({
  item,
  open,
  onOpenChange,
}: {
  item: Pick<Item, "id" | "name" | "maxLendingDays">
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ausleihen</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            Du nimmst „{item.name}“ jetzt mit. Bis wann bringst du es zurück?
          </DialogDescription>
        </DialogHeader>
        {/* A new form each time it opens, with a fresh default */}
        {open && <LendForm item={item} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function LendForm({
  item: { id: itemId, maxLendingDays },
  onDone,
}: {
  item: Pick<Item, "id" | "maxLendingDays">
  onDone: () => void
}) {
  const [allowed] = useState(() => dueWindow(new Date(), maxLendingDays))
  // A week, unless the item has to be back sooner
  const [initial] = useState(() => initialDue(new Date(), allowed))
  const [day, setDay] = useState(initial.day)
  const [time, setTime] = useState(initial.time)
  const [promised, setPromised] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { saving, save } = useSaveAndReload()
  const timeId = useId()
  const hintId = useId()
  const errorId = useId()
  const due = `${day}T${time}`
  const times = dueTimes(day, allowed)
  const bonnDay = (date: Date) => toBonnInput(date).slice(0, 10)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const check = checkDue(due, new Date(), maxLendingDays)
    if (!check.ok) {
      setError(check.error)
      return
    }
    const done = await save(
      () => lendItem({ data: { itemId, due, promised: true } }),
      `Ausgeliehen bis ${formatMoment(check.dueAt)} Uhr`,
    )
    if (done) onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Zurück am</legend>
        {/* Only days the lending may end on can be chosen (LEND-002) */}
        <Calendar
          mode="single"
          required
          timeZone={LENDING_TIME_ZONE}
          noonSafe
          className="mx-auto"
          selected={fromBonnInput(`${day}T12:00`) ?? undefined}
          defaultMonth={fromBonnInput(`${day}T12:00`) ?? undefined}
          startMonth={fromBonnInput(`${allowed.firstDay}T12:00`) ?? undefined}
          endMonth={
            allowed.lastDay
              ? (fromBonnInput(`${allowed.lastDay}T12:00`) ?? undefined)
              : undefined
          }
          disabled={(date) => !isDueDay(bonnDay(date), allowed)}
          onSelect={(date) => {
            const chosen = bonnDay(date)
            setDay(chosen)
            setTime((current) => clampDueTime(chosen, current, allowed))
            setError(null)
          }}
        />
        {maxLendingDays && (
          <p id={hintId} className="text-sm text-muted-foreground">
            Höchstens {daysText(maxLendingDays)}.
          </p>
        )}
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
          value={time}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setTime(e.target.value)
            setError(null)
          }}
        />
        {error && (
          <p id={errorId} className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          className="size-5 shrink-0"
          required
          checked={promised}
          onChange={(e) => setPromised(e.target.checked)}
        />
        Ich bringe es bis dahin zurück
      </label>
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={saving || !promised}>
          Ausleihen
        </Button>
      </DialogFooter>
    </form>
  )
}
