import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import type { ItemGroupWithMembers } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { LayersIcon, TriangleAlertIcon, XIcon } from "lucide-react"
import { setItemGroupMember } from "@/src/actions/itemGroupActions"
import { GROUP_KIND_LABEL, setPlacement } from "@/src/lib/itemGroups"
import { useItemReport } from "../item/useItemReport"
import { AddToGroupDialog } from "./AddToGroupDialog"
import { GroupMemberRow } from "./GroupMemberRow"

/** The groups an item is in, with the other items of each (UX-039) */
export function ItemGroups({
  itemId,
  groups,
  canEdit,
}: {
  itemId: number
  groups: ItemGroupWithMembers[]
  canEdit: boolean
}) {
  if (groups.length === 0 && !canEdit) return null
  return (
    <section aria-labelledby="item-groups" className="mt-6 grid gap-3">
      <h2
        id="item-groups"
        className="flex items-center gap-2 text-xl font-bold"
      >
        <LayersIcon className="size-5" aria-hidden="true" />
        Gehört zusammen mit
      </h2>
      {groups.map((group) => (
        <GroupCard
          key={group.id}
          itemId={itemId}
          group={group}
          canEdit={canEdit}
        />
      ))}
      {canEdit && (
        <AddToGroupDialog
          itemId={itemId}
          memberOf={groups.map(({ id }) => id)}
        />
      )}
    </section>
  )
}

function GroupCard({
  itemId,
  group,
  canEdit,
}: {
  itemId: number
  group: ItemGroupWithMembers
  canEdit: boolean
}) {
  const { saving, report } = useItemReport()
  const placement = group.kind === "set" ? setPlacement(group.members) : null
  const others = group.members.filter(({ id }) => id !== itemId)
  const thisStray = placement?.strayIds.has(itemId) ?? false

  return (
    <article aria-label={group.name} className="rounded-lg border p-3">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Badge variant="secondary">{GROUP_KIND_LABEL[group.kind]}</Badge>
          <h3 className="font-semibold wrap-anywhere">
            <Link
              to="/groups/$groupId"
              params={{ groupId: group.id.toString() }}
              className="block min-h-11 py-2 underline-offset-4 hover:underline"
            >
              {group.name}
            </Link>
          </h3>
        </div>
        {canEdit && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Aus "${group.name}" entfernen`}
            disabled={saving}
            onClick={() =>
              report(
                () =>
                  setItemGroupMember({
                    data: { groupId: group.id, itemId, member: false },
                  }),
                `Aus "${group.name}" entfernt`,
              )
            }
          >
            <XIcon />
          </Button>
        )}
      </header>
      {thisStray && (
        <p className="mt-2 flex items-center gap-1 text-sm font-medium text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          Dieses Item liegt woanders als der Rest des Sets
        </p>
      )}
      {placement?.scattered && (
        <p className="mt-2 flex items-center gap-1 text-sm font-medium text-warning">
          <TriangleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          Die Teile des Sets liegen an verschiedenen Orten
        </p>
      )}
      {others.length > 0 ? (
        <ul className="mt-2 grid gap-1">
          {others.map((member) => (
            <li key={member.id}>
              <GroupMemberRow
                item={member}
                stray={placement?.strayIds.has(member.id) ?? false}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          Noch keine anderen Items in dieser Gruppe.
        </p>
      )}
    </article>
  )
}
