import { ChoicePair } from "@components/lending/ChoicePair"
import { DuePicker, inputOf, usePicked } from "@components/lending/DuePicker"
import {
  type External,
  ExternalChoice,
} from "@components/lending/ExternalChoice"
import { type Period, PeriodPicker } from "@components/lending/PeriodPicker"
import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { useRouteContext } from "@tanstack/react-router"
import { type FormEvent, useId, useState } from "react"
import { formatMoment } from "@/src/lib/formatMoment"
import {
  blockedBy,
  blockedText,
  checkLending,
  daysText,
  dueWindow,
  fromBonnInput,
  type LendingCandidate,
  nextBooking,
  overlaps,
  startWindow,
  TAKEN,
  together,
} from "@/src/lib/lending"

/** What the form sends: when, and for whom */
export type LendingWanted = {
  start: string | null
  due: string
  promised: true
  external: External | null
  /** What several are for (LEND-010) */
  title: string | null
}

/**
 * Borrowing one item or several together (LEND-006): now or later
 * (LEND-004), for oneself or, by a lending admin, for an external party
 * (LEND-005). Only times free for all of them, within the shortest
 * maximum period, can be chosen; the borrower confirms the end
 */
export function LendForm({
  items,
  lend,
  onDone,
}: {
  items: LendingCandidate[]
  lend: (wanted: LendingWanted) => Promise<unknown>
  onDone: () => void
}) {
  const [now] = useState(() => new Date())
  const { maxLendingDays, bookings } = together(items)
  const several = items.length > 1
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
  // Lending admins can record it for an external party (LEND-005)
  const { canManageLendings } = useRouteContext({ from: "__root__" })
  const [external, setExternal] = useState<External | null>(null)
  const [title, setTitle] = useState("")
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
    const taken = blockedBy(items, check, new Date())
    if (taken.length > 0) return fail(several ? blockedText(taken) : TAKEN)
    const done = await save(
      () =>
        lend({
          ...wanted,
          promised: true,
          external,
          title: title.trim() || null,
        }),
      later
        ? `Angekündigt ab ${formatMoment(check.startAt)} Uhr`
        : `Ausgeliehen bis ${formatMoment(check.dueAt)} Uhr`,
    )
    if (done) onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      {canManageLendings && (
        <ExternalChoice value={external} onChange={setExternal} />
      )}
      {several && <PurposeField value={title} onChange={setTitle} />}
      <div className="grid gap-1">
        <ChoicePair
          legend="Ab wann"
          first={{ label: "Jetzt", disabled: !freeNow }}
          second={{ label: "Später" }}
          secondChosen={later}
          onChoose={setLater}
        />
        {!freeNow && (
          <p className="text-sm text-muted-foreground">
            {several
              ? "Gerade ist eins davon ausgeliehen."
              : "Gerade ist es ausgeliehen."}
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
        {`${external ? "Die Person bringt" : "Ich bringe"} ${several ? "sie" : "es"} bis dahin zurück`}
      </label>
      <div className="flex justify-end">
        <Button type="submit" className="h-11" disabled={saving || !promised}>
          {later ? "Ankündigen" : "Ausleihen"}
        </Button>
      </div>
    </form>
  )
}

/** What several items are for, to find them again (LEND-010) */
function PurposeField({
  value,
  onChange,
}: {
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="font-medium">
        Wofür? (freiwillig)
      </label>
      <Input
        id={id}
        aria-describedby={`${id}-hint`}
        value={value}
        maxLength={100}
        placeholder="z. B. Sommerfest"
        className="h-11"
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-hint`} className="text-sm text-muted-foreground">
        So erkennt man die Sachen auf den Ausleih-Seiten wieder.
      </p>
    </div>
  )
}
