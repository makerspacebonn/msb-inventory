import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import type { ItemGroup } from "@server/app/types"
import { useNavigate } from "@tanstack/react-router"
import { Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { deleteItemGroup } from "@/src/actions/itemGroupActions"
import { showError } from "@/src/lib/showError"

/** Deletes a group after asking; its items stay (UX-039) */
export function DeleteGroupDialog({ group }: { group: ItemGroup }) {
  const navigate = useNavigate()
  const remove = async () => {
    try {
      await deleteItemGroup({ data: { groupId: group.id } })
      toast.success(`Gruppe "${group.name}" gelöscht`)
      await navigate({ to: "/items" })
    } catch (error) {
      showError(error, "Die Gruppe konnte nicht gelöscht werden.")
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          className="min-w-11"
          aria-label="Gruppe löschen"
        >
          <Trash2Icon className="text-destructive" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gruppe löschen</DialogTitle>
          <DialogDescription>
            Die Gruppe "{group.name}" wird gelöscht. Ihre Items bleiben. Im
            Änderungsprotokoll lässt sich das rückgängig machen.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Abbrechen</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="destructive" onClick={remove}>
              Löschen
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
