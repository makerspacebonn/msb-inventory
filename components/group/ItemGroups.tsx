import { Badge } from "@components/ui/badge"
import { Button } from "@components/ui/button"
import type { ItemGroupWithMembers } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { LayersIcon, XIcon } from "lucide-react"
import { setItemGroupMember } from "@/src/actions/itemGroupActions"
import { GROUP_KIND_LABEL, setPlacement } from "@/src/lib/itemGroups"
import { useSaveAndReload } from "../useSaveAndReload"
import { GroupMemberRow } from "./GroupMemberRow"
import { WarningNote } from "./WarningNote"

/**
 * The groups an item is in, with the other items of each (UX-039); right
 * below the item's location (UX-044). New groups come from the "Mehr" menu
 */
export function ItemGroups({
  itemId,
  locationId,
  groups,
  canEdit,
}: {
  itemId: number
  locationId: number | null
  groups: ItemGroupWithMembers[]
  canEdit: boolean
}) {
  if (groups.length === 0) return null
  return (
    <section aria-labelledby="item-groups" className="grid gap-3">
      <h2
        id="item-groups"
        className="flex items-center gap-2 text-lg font-bold"
      >
        <LayersIcon className="size-5" aria-hidden="true" />
        Gehört zusammen mit
      </h2>
      {groups.map((group) => (
        <GroupCard
          key={group.id}
          itemId={itemId}
          locationId={locationId}
          group={group}
          canEdit={canEdit}
        />
      ))}
    </section>
  )
}

function GroupCard({
  itemId,
  locationId,
  group,
  canEdit,
}: {
  itemId: number
  locationId: number | null
  group: ItemGroupWithMembers
  canEdit: boolean
}) {
  const { saving, save } = useSaveAndReload()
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
              save(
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
        <WarningNote className="mt-2">
          Dieses Item liegt woanders als der Rest des Sets
        </WarningNote>
      )}
      {placement?.scattered && (
        <WarningNote className="mt-2">
          Die Teile des Sets liegen an verschiedenen Orten
        </WarningNote>
      )}
      {others.length > 0 ? (
        <ul className="mt-2 grid gap-1">
          {others.map((member) => (
            <li key={member.id}>
              <GroupMemberRow
                item={member}
                stray={placement?.strayIds.has(member.id) ?? false}
                samePlace={
                  locationId !== null && member.locationId === locationId
                }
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
