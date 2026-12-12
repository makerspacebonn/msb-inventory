import { GroupKindFields } from "@components/group/GroupKindFields"
import { ItemList } from "@components/ItemList"
import { useItemReport } from "@components/item/useItemReport"
import { Badge } from "@components/ui/badge"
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
import { Input } from "@components/ui/input"
import type { ItemGroupKind, ItemGroupWithMembers } from "@server/app/types"
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router"
import { PencilIcon, Trash2Icon, TriangleAlertIcon, XIcon } from "lucide-react"
import { type FormEvent, useState } from "react"
import { toast } from "sonner"
import {
  deleteItemGroup,
  fetchItemGroup,
  setItemGroupMember,
  updateItemGroup,
} from "@/src/actions/itemGroupActions"
import { useAuth } from "@/src/context/AuthContext"
import {
  GROUP_KIND_HINT,
  GROUP_KIND_LABEL,
  setPlacement,
} from "@/src/lib/itemGroups"
import { showError } from "@/src/lib/showError"

// A group of items that belong together (UX-039)
export const Route = createFileRoute("/groups/$groupId")({
  component: RouteComponent,
  loader: ({ params }) =>
    fetchItemGroup({ data: { groupId: parseInt(params.groupId, 10) } }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.name} | Gruppe | MSB Inventar`
          : "Gruppe | MSB Inventar",
      },
    ],
  }),
})

function RouteComponent() {
  const group = Route.useLoaderData()
  const { isLoggedIn } = useAuth()

  if (!group) {
    return (
      <div className="mx-auto max-w-128 p-4 text-center">
        <h1 className="mb-2 text-2xl font-bold">Gruppe nicht gefunden</h1>
        <p className="mb-4 text-muted-foreground">
          Diese Gruppe gibt es nicht oder sie wurde gelöscht.
        </p>
        <Button asChild variant="outline">
          <Link to="/items">Zu allen Items</Link>
        </Button>
      </div>
    )
  }

  const placement = group.kind === "set" ? setPlacement(group.members) : null

  return (
    <div className="mx-auto max-w-5xl p-4">
      {isLoggedIn && (
        <div className="mb-4 flex flex-wrap justify-end gap-2">
          <EditGroupDialog group={group} />
          <DeleteGroupDialog group={group} />
        </div>
      )}
      <Badge variant="secondary">{GROUP_KIND_LABEL[group.kind]}</Badge>
      <h1 className="mt-1 text-3xl font-bold wrap-anywhere">{group.name}</h1>
      <p className="mt-1 text-muted-foreground">
        {GROUP_KIND_HINT[group.kind]}
      </p>
      {placement?.scattered && (
        <p className="mt-3 flex items-center gap-1 font-medium text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          Die Teile des Sets liegen an verschiedenen Orten
        </p>
      )}

      <h2 className="mt-6 mb-3 text-lg font-semibold">
        {group.members.length} {group.members.length === 1 ? "Item" : "Items"}
      </h2>
      {group.members.length > 0 ? (
        <ItemList
          items={group.members}
          renderAction={(item) => (
            <MemberAction
              groupId={group.id}
              itemId={item.id}
              itemName={item.name}
              stray={placement?.strayIds.has(item.id) ?? false}
              canEdit={isLoggedIn}
            />
          )}
        />
      ) : (
        <p className="text-muted-foreground">Die Gruppe ist leer.</p>
      )}
      {isLoggedIn && (
        <p className="mt-6 text-sm text-muted-foreground">
          Weitere Items fügst du auf ihrer Seite hinzu, mit "Zu Gruppe
          hinzufügen".
        </p>
      )}
    </div>
  )
}

function MemberAction({
  groupId,
  itemId,
  itemName,
  stray,
  canEdit,
}: {
  groupId: number
  itemId: number
  itemName: string
  stray: boolean
  canEdit: boolean
}) {
  const { saving, report } = useItemReport()
  return (
    <>
      {stray && (
        <p className="mt-0.5 flex items-center gap-1 text-sm font-medium text-warning">
          <TriangleAlertIcon className="size-3 shrink-0" aria-hidden="true" />
          Liegt woanders als der Rest
        </p>
      )}
      {canEdit && (
        <Button
          variant="outline"
          size="sm"
          className="mt-2 w-full"
          disabled={saving}
          aria-label={`${itemName} aus der Gruppe entfernen`}
          onClick={() =>
            report(
              () =>
                setItemGroupMember({
                  data: { groupId, itemId, member: false },
                }),
              `"${itemName}" entfernt`,
            )
          }
        >
          <XIcon />
          Entfernen
        </Button>
      )}
    </>
  )
}

function EditGroupDialog({ group }: { group: ItemGroupWithMembers }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(group.name)
  const [kind, setKind] = useState<ItemGroupKind>(group.kind)
  const { saving, report } = useItemReport()

  const save = async (e: FormEvent) => {
    e.preventDefault()
    await report(
      () => updateItemGroup({ data: { groupId: group.id, name, kind } }),
      "Gruppe gespeichert",
    )
    setOpen(false)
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
        <form onSubmit={save} className="grid gap-3">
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

function DeleteGroupDialog({ group }: { group: ItemGroupWithMembers }) {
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
