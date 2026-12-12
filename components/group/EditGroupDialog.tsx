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
import { Input } from "@components/ui/input"
import type { ItemGroup, ItemGroupKind } from "@server/app/types"
import { PencilIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { updateItemGroup } from "@/src/actions/itemGroupActions"
import { useSaveAndReload } from "../useSaveAndReload"
import { GroupKindFields } from "./GroupKindFields"

/** Renames a group or changes its kind (UX-039) */
export function EditGroupDialog({ group }: { group: ItemGroup }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(group.name)
  const [kind, setKind] = useState<ItemGroupKind>(group.kind)
  const { saving, save } = useSaveAndReload()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const saved = await save(
      () => updateItemGroup({ data: { groupId: group.id, name, kind } }),
      "Gruppe gespeichert",
    )
    if (saved) setOpen(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setName(group.name)
        setKind(group.kind)
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">
          <PencilIcon />
          Bearbeiten
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gruppe bearbeiten</DialogTitle>
          <DialogDescription>Name und Art der Gruppe.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-1.5">
            <label htmlFor="group-name" className="text-sm font-medium">
              Name
            </label>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <GroupKindFields value={kind} onChange={setKind} />
          <DialogFooter>
            <Button type="submit" disabled={saving || !name.trim()}>
              Speichern
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
