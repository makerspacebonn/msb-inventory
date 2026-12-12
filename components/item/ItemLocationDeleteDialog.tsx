import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"

/** Asks before taking the item's location away; opened from its "more" menu */
export function ItemLocationDeleteDialog({
  onDeleteLocation,
  open,
  onOpenChange,
}: {
  onDeleteLocation: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ort entfernen?</DialogTitle>
          <DialogDescription>
            Möchtest du den Ort von diesem Item wirklich entfernen? Das Item
            wird danach keinem Ort mehr zugeordnet sein.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Abbrechen</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="destructive" onClick={onDeleteLocation}>
              Entfernen
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
