import { ConfirmDialog } from "@components/ConfirmDialog"
import { Button } from "@components/ui/button"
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
    } catch (error) {
      showError(error, "Die Gruppe konnte nicht gelöscht werden.")
      return false
    }
    toast.success(`Gruppe "${group.name}" gelöscht`)
    await navigate({ to: "/items" })
  }
  return (
    <ConfirmDialog
      title="Gruppe löschen?"
      description={`Die Gruppe „${group.name}“ wird gelöscht. Ihre Items bleiben. Im Änderungsprotokoll lässt sich das rückgängig machen.`}
      confirmLabel="Löschen"
      onConfirm={remove}
      trigger={
        <Button
          variant="outline"
          className="min-w-11"
          aria-label="Gruppe löschen"
        >
          <Trash2Icon className="text-destructive" />
        </Button>
      }
    />
  )
}
