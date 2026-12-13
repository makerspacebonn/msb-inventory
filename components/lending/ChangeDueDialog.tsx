import { DuePicker, useDuePicker } from "@components/lending/DuePicker"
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
import { dueInWindow } from "@/src/lib/lending"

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
  // No upper limit: that's the exception lending admins make
  const { picker, check } = useDuePicker(null, (allowed) =>
    dueInWindow(lending.dueAt, allowed),
  )
  const { saving, save } = useSaveAndReload()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const checked = check()
    if (!checked) return
    const done = await save(
      () =>
        changeLendingDue({ data: { lendingId: lending.id, due: checked.due } }),
      `Zurück bis ${formatMoment(checked.dueAt)} Uhr`,
    )
    if (done) onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DuePicker {...picker} />
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={saving}>
          Speichern
        </Button>
      </DialogFooter>
    </form>
  )
}
