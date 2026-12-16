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
import { Loader2 } from "lucide-react"
import { type ReactNode, useState } from "react"

/**
 * Asks before something that is hard to take back (ARCH-017). While the
 * action runs the dialog stays open, shows that it's busy and can't be
 * sent twice or closed; it closes when the action is done. An action that
 * returns false (it failed and said so) keeps it open for another try.
 *
 * Opened by its `trigger`, or from outside with `open`/`onOpenChange`
 */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  cancelLabel = "Abbrechen",
  onConfirm,
  trigger,
  open: openFromOutside,
  onOpenChange,
  destructive = true,
  canConfirm = true,
  children,
}: {
  title: string
  description: ReactNode
  confirmLabel: string
  cancelLabel?: string
  // biome-ignore lint/suspicious/noConfusingVoidType: actions that can't fail return nothing
  onConfirm: () => Promise<boolean | void> | void
  trigger?: ReactNode
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Red confirm button; false for actions that only cost something */
  destructive?: boolean
  /** False while something is still missing, e.g. a printer to print on */
  canConfirm?: boolean
  /** More than the description, e.g. a list of what will happen */
  children?: ReactNode
}) {
  const [openHere, setOpenHere] = useState(false)
  const [busy, setBusy] = useState(false)
  const open = openFromOutside ?? openHere
  const setOpen = (next: boolean) => {
    setOpenHere(next)
    onOpenChange?.(next)
  }

  const confirm = async () => {
    setBusy(true)
    try {
      if ((await onConfirm()) !== false) setOpen(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next)
      }}
    >
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            {description}
          </DialogDescription>
        </DialogHeader>
        {children}
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={busy}
          >
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            onClick={confirm}
            disabled={busy || !canConfirm}
          >
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
