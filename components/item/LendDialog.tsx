import { DuePicker, inputOf, usePicked } from "@components/lending/DuePicker"
import { type Period, PeriodPicker } from "@components/lending/PeriodPicker"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { useSaveAndReload } from "@components/useSaveAndReload"
import type { Item } from "@server/app/types"
import { type FormEvent, useState } from "react"
import { lendItem } from "@/src/actions/lendingActions"
import { formatMoment } from "@/src/lib/formatMoment"
import {
  bookingsOf,
  checkLending,
  daysText,
  dueWindow,
  fromBonnInput,
  type ItemLendings,
  nextBooking,
  overlaps,
  startWindow,
  TAKEN,
} from "@/src/lib/lending"

/**
 * Borrowing an item (LEND-001), now or from a later start (LEND-004):
 * until when, confirmed by the borrower. Times are Bonn time, whatever the
 * device's time zone
 */
export function LendDialog({
  item,
  lendings,
  open,
  onOpenChange,
}: {
  item: Pick<Item, "id" | "name" | "maxLendingDays">
  lendings: ItemLendings
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Ausleihen</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            Wann nimmst du „{item.name}“ mit, und bis wann bringst du es zurück?
          </DialogDescription>
        </DialogHeader>
        {/* A new form each time it opens, with a fresh default */}
        {open && (
          <LendForm
            item={item}
            lendings={lendings}
            onDone={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function LendForm({
  item: { id: itemId, maxLendingDays },
  lendings,
  onDone,
}: {
  item: Pick<Item, "id" | "maxLendingDays">
  lendings: ItemLendings
  onDone: () => void
}) {
  const [now] = useState(() => new Date())
  const bookings = bookingsOf(lendings)
  // Someone has it now (an overdue one too): then only later
  const freeNow = !overlaps(
    bookings,
    { startAt: now, dueAt: new Date(now.getTime() + 60_000) },
    now,
  )
  const [later, setLater] = useState(!freeNow)
  // From now: today is the start, the end is tapped (none chosen at first),
  // within the item's limit and before the next booking
  const [nowAllowed] = useState(() =>
    dueWindow(now, maxLendingDays, nextBooking(bookings, now)),
  )
  const due = usePicked(() => null)
  // Later: nothing chosen until the borrower picks both days (LEND-004)
  const [startAllowed] = useState(() => startWindow(now, bookings))
  const [period, setPeriod] = useState<Period>({ start: null, due: null })
  const [periodError, setPeriodError] = useState<string | null>(null)
  const startAt = period.start && fromBonnInput(inputOf(period.start))
  const periodDueAllowed = startAt
    ? dueWindow(startAt, maxLendingDays, nextBooking(bookings, startAt))
    : null
  const [promised, setPromised] = useState(false)
  const { saving, save } = useSaveAndReload()

  const fail = (error: string) =>
    later ? setPeriodError(error) : due.setError(error)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (later && !period.start)
      return fail("Bitte den Tag der Abholung wählen.")
    const end = later ? period.due : due.value
    if (!end) return fail("Bitte den Tag der Rückgabe wählen.")
    const wanted = {
      start: later && period.start ? inputOf(period.start) : null,
      due: inputOf(end),
    }
    const check = checkLending(wanted, new Date(), maxLendingDays)
    if (!check.ok) return fail(check.error)
    if (overlaps(bookings, check, new Date())) return fail(TAKEN)
    const done = await save(
      () => lendItem({ data: { itemId, ...wanted, promised: true } }),
      later
        ? `Angekündigt ab ${formatMoment(check.startAt)} Uhr`
        : `Ausgeliehen bis ${formatMoment(check.dueAt)} Uhr`,
    )
    if (done) onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-1">
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="sr-only">Ab wann</legend>
          <Button
            type="button"
            variant={later ? "outline" : "default"}
            className="h-11"
            aria-pressed={!later}
            disabled={!freeNow}
            onClick={() => setLater(false)}
          >
            Jetzt
          </Button>
          <Button
            type="button"
            variant={later ? "default" : "outline"}
            className="h-11"
            aria-pressed={later}
            onClick={() => setLater(true)}
          >
            Später
          </Button>
        </fieldset>
        {!freeNow && (
          <p className="text-sm text-muted-foreground">
            Gerade ist es ausgeliehen.
          </p>
        )}
      </div>
      {later ? (
        <PeriodPicker
          startAllowed={startAllowed}
          dueAllowed={periodDueAllowed}
          value={period}
          onChange={(value) => {
            setPeriod(value)
            setPeriodError(null)
          }}
          hint={maxLendingDays && `Höchstens ${daysText(maxLendingDays)}.`}
          error={periodError}
        />
      ) : (
        <DuePicker
          startDay={nowAllowed.firstDay}
          allowed={nowAllowed}
          value={due.value}
          onChange={due.onChange}
          hint={maxLendingDays && `Höchstens ${daysText(maxLendingDays)}.`}
          error={due.error}
        />
      )}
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
          {later ? "Ankündigen" : "Ausleihen"}
        </Button>
      </DialogFooter>
    </form>
  )
}
