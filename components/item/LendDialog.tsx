import { DuePicker } from "@components/lending/DuePicker"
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
import { checkDue, daysText, dueWindow, initialDue } from "@/src/lib/lending"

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
  const [due, setDue] = useState(() => initialDue(new Date(), allowed))
  const [promised, setPromised] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { saving, save } = useSaveAndReload()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const value = `${due.day}T${due.time}`
    const check = checkDue(value, new Date(), maxLendingDays)
    if (!check.ok) {
      setError(check.error)
      return
    }
    const done = await save(
      () => lendItem({ data: { itemId, due: value, promised: true } }),
      `Ausgeliehen bis ${formatMoment(check.dueAt)} Uhr`,
    )
    if (done) onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DuePicker
        allowed={allowed}
        value={due}
        onChange={(value) => {
          setDue(value)
          setError(null)
        }}
        hint={maxLendingDays && `Höchstens ${daysText(maxLendingDays)}.`}
        error={error}
      />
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
