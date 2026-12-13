import { DuePicker, inputOf, usePicked } from "@components/lending/DuePicker"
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
import { type FormEvent, type ReactNode, useState } from "react"
import {
  changeLendingDue,
  changeTogetherDue,
} from "@/src/actions/lendingActions"
import { formatMoment } from "@/src/lib/formatMoment"
import { checkDue, dueInWindow, dueWindow } from "@/src/lib/lending"

type Change = (due: string) => Promise<unknown>

/**
 * A lending admin moves the end of a lending, also beyond the item's
 * maximum period: the exception they can make (LEND-003)
 */
export function ChangeDueDialog({
  lending,
}: {
  lending: { id: number; dueAt: Date; item: { name: string } }
}) {
  return (
    <DueDialog
      dueAt={lending.dueAt}
      what={lending.item.name}
      label={`Rückgabe von ${lending.item.name} ändern`}
      change={(due) =>
        changeLendingDue({ data: { lendingId: lending.id, due } })
      }
    >
      Ändern
    </DueDialog>
  )
}

/** Moves the end of everything lent together at once (LEND-009) */
export function ChangeTogetherDueDialog({
  together,
  count,
  dueAt,
}: {
  together: string
  count: number
  /** The end of the first one due */
  dueAt: Date
}) {
  return (
    <DueDialog
      dueAt={dueAt}
      what={`Alle ${count} Items`}
      change={(due) => changeTogetherDue({ data: { together, due } })}
    >
      Rückgabe aller ändern
    </DueDialog>
  )
}

function DueDialog({
  dueAt,
  what,
  label,
  change,
  children,
}: {
  dueAt: Date
  /** What is moved, for the description */
  what: string
  /** For screen readers, when the button text doesn't say which lending */
  label?: string
  change: Change
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-11 shrink-0" aria-label={label}>
          {children}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-dvh overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Rückgabe ändern</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {what}, bisher bis {formatMoment(dueAt)} Uhr. Auch über die sonst
            erlaubte Ausleihzeit hinaus.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <ChangeDueForm
            dueAt={dueAt}
            change={change}
            onDone={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ChangeDueForm({
  dueAt,
  change,
  onDone,
}: {
  dueAt: Date
  change: Change
  onDone: () => void
}) {
  // No upper limit: that's the exception lending admins make
  const [allowed] = useState(() => dueWindow(new Date(), null))
  const due = usePicked(() => dueInWindow(dueAt, allowed))
  const { saving, save } = useSaveAndReload()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!due.value) return
    const input = inputOf(due.value)
    const check = checkDue(input, new Date(), null)
    if (!check.ok) {
      due.setError(check.error)
      return
    }
    const done = await save(
      () => change(input),
      `Zurück bis ${formatMoment(check.dueAt)} Uhr`,
    )
    if (done) onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DuePicker
        allowed={allowed}
        value={due.value}
        onChange={due.onChange}
        error={due.error}
      />
      <DialogFooter>
        <Button type="submit" className="h-11" disabled={saving}>
          Speichern
        </Button>
      </DialogFooter>
    </form>
  )
}
