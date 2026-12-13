import { DuePicker } from "@components/lending/DuePicker"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { type FormEvent, useState } from "react"
import { changeLendingDue } from "@/src/actions/lendingActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { checkDue, dueInWindow, dueWindow } from "@/src/lib/lending"

/**
 * A lending admin moves the end of a lending, also beyond the item's
 * maximum period: the exception they can make (LEND-003)
 */
export function ChangeDueDialog({
  lending,
}: {
  lending: { id: number; dueAt: Date; item: { name: string } }
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="h-11 shrink-0"
          aria-label={`Rückgabe von ${lending.item.name} ändern`}
        >
          Ändern
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Rückgabe ändern</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {lending.item.name}, bisher bis {formatMoment(lending.dueAt)} Uhr.
            Auch länger, als das Item sonst ausgeliehen werden darf.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <ChangeDueForm lending={lending} onDone={() => setOpen(false)} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChangeDueForm({
  lending,
  onDone,
}: {
  lending: { id: number; dueAt: Date }
  onDone: () => void
}) {
  const [allowed] = useState(() => dueWindow(new Date(), null))
  const [due, setDue] = useState(() => dueInWindow(lending.dueAt, allowed))
  const [error, setError] = useState<string | null>(null)
  const { saving, save } = useSaveAndReload()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const value = `${due.day}T${due.time}`
    const check = checkDue(value, new Date(), null)
    if (!check.ok) {
      setError(check.error)
      return
    }
    const done = await save(
      () => changeLendingDue({ data: { lendingId: lending.id, due: value } }),
      `Zurück bis ${formatMoment(check.dueAt)} Uhr`,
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
        error={error}
      />
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={saving}>
          Speichern
        </Button>
      </DialogFooter>
    </form>
  )
}
