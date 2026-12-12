import { DeleteGroupDialog } from "@components/group/DeleteGroupDialog"
import { EditGroupDialog } from "@components/group/EditGroupDialog"
import { WarningNote } from "@components/group/WarningNote"
import { ItemList } from "@components/ItemList"
import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { createFileRoute, Link } from "@tanstack/react-router"
import { XIcon } from "lucide-react"
import {
  fetchItemGroup,
  setItemGroupMember,
} from "@/src/actions/itemGroupActions"
import { useAuth } from "@/src/context/AuthContext"
import {
  GROUP_KIND_HINT,
  GROUP_KIND_LABEL,
  setPlacement,
} from "@/src/lib/itemGroups"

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
        <WarningNote className="mt-3">
          Die Teile des Sets liegen an verschiedenen Orten
        </WarningNote>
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
  const { saving, save } = useSaveAndReload()
  return (
    <>
      {stray && (
        <WarningNote className="mt-0.5">
          Liegt woanders als der Rest
        </WarningNote>
      )}
      {canEdit && (
        <Button
          variant="outline"
          size="sm"
          className="mt-2 w-full"
          disabled={saving}
          aria-label={`${itemName} aus der Gruppe entfernen`}
          onClick={() =>
            save(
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
