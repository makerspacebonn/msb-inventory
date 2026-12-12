import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import { Input } from "@components/ui/input"
import type { ItemGroup, ItemGroupKind } from "@server/app/types"
import { useRouter } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import {
  createItemGroup,
  fetchItemGroups,
  setItemGroupMember,
} from "@/src/actions/itemGroupActions"
import { GROUP_KIND_LABEL } from "@/src/lib/itemGroups"
import { showError } from "@/src/lib/showError"
import { GroupKindFields } from "./GroupKindFields"

/**
 * Puts an item into a group: an existing one, found by name, or a new one
 * (UX-039)
 */
export function AddToGroupDialog({
  itemId,
  memberOf,
}: {
  itemId: number
  /** Groups the item is in already */
  memberOf: number[]
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [groups, setGroups] = useState<ItemGroup[] | null>(null)
  const [name, setName] = useState("")
  const [kind, setKind] = useState<ItemGroupKind>("set")
  const [saving, setSaving] = useState(false)

  const openDialog = async (next: boolean) => {
    setOpen(next)
    if (!next) return
    setName("")
    setGroups(null)
    try {
      setGroups(await fetchItemGroups())
    } catch (error) {
      showError(error, "Die Gruppen konnten nicht geladen werden.")
    }
  }

  const save = async (action: () => Promise<unknown>, thanks: string) => {
    setSaving(true)
    try {
      await action()
      await router.invalidate()
      setOpen(false)
      toast.success(thanks)
    } catch (error) {
      showError(error, "Das konnte nicht gespeichert werden.")
    } finally {
      setSaving(false)
    }
  }

  const query = name.trim().toLowerCase()
  const choices = (groups ?? []).filter(
    (group) =>
      !memberOf.includes(group.id) && group.name.toLowerCase().includes(query),
  )
  const exactMatch = (groups ?? []).some(
    (group) => group.name.toLowerCase() === query,
  )

  const create = (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    void save(
      () => createItemGroup({ data: { name, kind, itemId } }),
      `Gruppe "${name.trim()}" angelegt`,
    )
  }

  return (
    <Dialog open={open} onOpenChange={openDialog}>
      <DialogTrigger asChild>
        <Button variant="outline" className="w-full">
          <PlusIcon />
          Zu Gruppe hinzufügen
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Zu Gruppe hinzufügen</DialogTitle>
          <DialogDescription>
            Wähle eine Gruppe oder lege eine neue an.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={create} className="grid min-w-0 gap-3">
          <div className="grid gap-1.5">
            <label htmlFor="group-name" className="text-sm font-medium">
              Name der Gruppe
            </label>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="z.B. Lötstation Weller"
              autoComplete="off"
            />
          </div>

          {groups === null ? (
            <p className="text-sm text-muted-foreground">
              Gruppen werden geladen …
            </p>
          ) : (
            choices.length > 0 && (
              <ul
                aria-label="Vorhandene Gruppen"
                className="grid max-h-64 gap-1 overflow-y-auto"
              >
                {choices.map((group) => (
                  <li key={group.id}>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto min-h-11 w-full justify-between whitespace-normal text-left"
                      disabled={saving}
                      onClick={() =>
                        save(
                          () =>
                            setItemGroupMember({
                              data: { groupId: group.id, itemId, member: true },
                            }),
                          `Zu "${group.name}" hinzugefügt`,
                        )
                      }
                    >
                      <span className="min-w-0 wrap-anywhere">
                        {group.name}
                      </span>
                      <span className="shrink-0 text-sm text-muted-foreground">
                        {GROUP_KIND_LABEL[group.kind]} ·{" "}
                        {group.memberIds.length}{" "}
                        {group.memberIds.length === 1 ? "Item" : "Items"}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
            )
          )}

          {query && !exactMatch && (
            <div className="grid gap-3 border-t pt-3">
              <GroupKindFields value={kind} onChange={setKind} />
              <Button type="submit" disabled={saving}>
                <PlusIcon />
                Als neue Gruppe anlegen
              </Button>
            </div>
          )}
        </form>
      </DialogContent>
    </Dialog>
  )
}
