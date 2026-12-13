import { Button } from "@components/ui/button"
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
import { type FormEvent, useId, useState } from "react"
import { lendItem } from "@/src/actions/lendingActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { checkDue, defaultDueInput, toBonnInput } from "@/src/lib/lending"

/**
 * Borrowing an item now (LEND-001): until when, confirmed by the borrower.
 * Times are Bonn time, whatever the device's time zone
 */
export function LendDialog({
  itemId,
  itemName,
  open,
  onOpenChange,
}: {
  itemId: number
  itemName: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ausleihen</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            Du nimmst „{itemName}“ jetzt mit. Bis wann bringst du es zurück?
          </DialogDescription>
        </DialogHeader>
        {/* A new form each time it opens, with a fresh default */}
        {open && (
          <LendForm itemId={itemId} onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function LendForm({ itemId, onDone }: { itemId: number; onDone: () => void }) {
  const [now] = useState(() => new Date())
  const [due, setDue] = useState(() => defaultDueInput(now))
  const [promised, setPromised] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { saving, save } = useSaveAndReload()
  const dueId = useId()
  const errorId = useId()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const check = checkDue(due, new Date())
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
      <div className="grid gap-2">
        <Label htmlFor={dueId}>Zurück bis</Label>
        <Input
          id={dueId}
          type="datetime-local"
          required
          min={toBonnInput(now)}
          value={due}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(e) => {
            setDue(e.target.value)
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
