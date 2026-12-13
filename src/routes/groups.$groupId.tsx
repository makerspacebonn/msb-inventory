import { DeleteGroupDialog } from "@components/group/DeleteGroupDialog"
import { EditGroupDialog } from "@components/group/EditGroupDialog"
import { GroupMembers } from "@components/group/GroupMembers"
import { Button } from "@components/ui/button"
import { createFileRoute, Link } from "@tanstack/react-router"
import { LayersIcon } from "lucide-react"
import { fetchItemGroup } from "@/src/actions/itemGroupActions"
import { useAuth } from "@/src/context/AuthContext"
import {
  GROUP_KIND_HINT,
  GROUP_KIND_LABEL,
  setPlacement,
} from "@/src/lib/itemGroups"

// A group of items that belong together (UX-039), laid out like an item's
// page (UX-053)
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
      <div className="mx-auto max-w-128 text-center">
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
  const count = group.members.length

  return (
    <div className="mx-auto grid max-w-128 gap-4">
      <header>
        <p className="flex items-center gap-1.5 text-sm font-semibold text-brand-text">
          <LayersIcon className="size-4" aria-hidden="true" />
          {GROUP_KIND_LABEL[group.kind]}
        </p>
        <h1 className="text-2xl leading-tight font-bold wrap-anywhere">
          {group.name}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {GROUP_KIND_HINT[group.kind]}
        </p>
      </header>

      <section aria-labelledby="group-members" className="grid gap-2">
        <h2 id="group-members" className="font-semibold">
          {count} {count === 1 ? "Item" : "Items"}
          {placement && count > 1 && (
            <span className="font-normal text-muted-foreground">
              {" "}
              · {placeSummary(placement.strayIds.size, placement.scattered)}
            </span>
          )}
        </h2>
        {count > 0 ? (
          <GroupMembers
            groupId={group.id}
            members={group.members}
            strayIds={placement?.strayIds ?? new Set()}
            canEdit={isLoggedIn}
          />
        ) : (
          <p className="text-muted-foreground">Die Gruppe ist leer.</p>
        )}
        {isLoggedIn && (
          <p className="text-sm text-muted-foreground">
            Weitere Items fügst du auf ihrer Seite hinzu, mit „Zu Gruppe
            hinzufügen“ im Menü „Mehr“.
          </p>
        )}
      </section>

      {isLoggedIn && (
        // Rarely needed, so after what the page is for
        <section
          aria-labelledby="group-manage"
          className="grid gap-2 border-t pt-4"
        >
          <h2
            id="group-manage"
            className="text-sm font-semibold text-muted-foreground"
          >
            Gruppe verwalten
          </h2>
          <div className="flex flex-wrap gap-2">
            <EditGroupDialog group={group} />
            <DeleteGroupDialog group={group} />
          </div>
        </section>
      )}
    </div>
  )
}

/** Where a set's parts are, in a few words */
function placeSummary(elsewhere: number, scattered: boolean): string {
  if (scattered) return "an verschiedenen Orten"
  if (elsewhere === 0) return "alle am selben Ort"
  return `${elsewhere} davon woanders`
}
