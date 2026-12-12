import type { Item, ItemGroupWithMembers } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { ChevronRightIcon, LayersIcon } from "lucide-react"
import { imageUrl } from "@/src/lib/imageUrls"
import { GROUP_KIND_LABEL, groupSummary } from "@/src/lib/itemGroups"

/** The item whose page shows the groups */
type PageItem = Pick<Item, "id" | "locationId">

/**
 * The groups an item is in (UX-039), right below its location (UX-044): one
 * line each, saying what else belongs to it and where, and opening the
 * group's page (UX-052). New groups come from the "Mehr" menu
 */
export function ItemGroups({
  item,
  groups,
}: {
  item: PageItem
  groups: ItemGroupWithMembers[]
}) {
  if (groups.length === 0) return null
  return (
    <section aria-labelledby="item-groups" className="grid gap-2">
      <h2 id="item-groups" className="sr-only">
        Gehört zusammen mit
      </h2>
      <ul className="grid gap-2">
        {groups.map((group) => (
          <li key={group.id}>
            <GroupLine group={group} item={item} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function GroupLine({
  group,
  item,
}: {
  group: ItemGroupWithMembers
  item: PageItem
}) {
  // Another part with a photo shows what the group is about
  const pictured = group.members.find(
    ({ id, imagePath }) => id !== item.id && imagePath,
  )
  return (
    <Link
      to="/groups/$groupId"
      params={{ groupId: group.id.toString() }}
      className="flex min-h-14 items-center gap-3 rounded-xl bg-brand-surface px-3 py-2 text-sm hover:underline"
    >
      <LayersIcon
        className="size-5 shrink-0 text-brand-text"
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 wrap-anywhere">
        <strong className="font-semibold">
          Teil vom {GROUP_KIND_LABEL[group.kind]} „{group.name}“.
        </strong>{" "}
        {groupSummary(group, item)}
      </span>
      {pictured?.imagePath && (
        <img
          src={imageUrl("items", pictured.imagePath, "s")}
          alt=""
          loading="lazy"
          className="size-10 shrink-0 rounded-md object-cover"
        />
      )}
      <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
    </Link>
  )
}
