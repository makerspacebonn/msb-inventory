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
import { useSaveAndReload } from "@components/useSaveAndReload"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import { ImageIcon, MapPinIcon, TriangleAlertIcon, XIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { setItemGroupMember } from "@/src/actions/itemGroupActions"
import { imageUrl } from "@/src/lib/imageUrls"

/**
 * A group's items (UX-053): photo, name and place, each opening its page;
 * a set's parts kept elsewhere stand out
 */
export function GroupMembers({
  groupId,
  groupName,
  members,
  strayIds,
  canEdit,
}: {
  groupId: number
  groupName: string
  members: Item[]
  /** Parts of a set kept somewhere else than the rest */
  strayIds: Set<number>
  canEdit: boolean
}) {
  return (
    <ul className="grid gap-2">
      {members.map((item) => (
        <li key={item.id}>
          <MemberRow
            groupId={groupId}
            groupName={groupName}
            item={item}
            stray={strayIds.has(item.id)}
            canEdit={canEdit}
          />
        </li>
      ))}
    </ul>
  )
}

function MemberRow({
  groupId,
  groupName,
  item,
  stray,
  canEdit,
}: {
  groupId: number
  groupName: string
  item: Item
  stray: boolean
  canEdit: boolean
}) {
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-xl border bg-card pr-1",
        stray && "border-warning bg-warning-surface",
      )}
    >
      <Link
        to="/i/$itemId"
        params={{ itemId: item.id.toString() }}
        className="flex min-w-0 flex-1 items-center gap-3 p-2 hover:underline"
      >
        {item.imagePath ? (
          <img
            src={imageUrl("items", item.imagePath, "s")}
            alt=""
            loading="lazy"
            className="size-16 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span
            className="grid size-16 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"
            aria-hidden="true"
          >
            <ImageIcon className="size-6" />
          </span>
        )}
        <span className="grid min-w-0">
          <span className="font-semibold wrap-anywhere">{item.name}</span>
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPinIcon className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.locationName ?? "Ohne Ort"}</span>
          </span>
          {stray && (
            <span className="flex items-center gap-1 text-sm font-medium text-warning">
              <TriangleAlertIcon
                className="size-4 shrink-0"
                aria-hidden="true"
              />
              Liegt woanders als der Rest
            </span>
          )}
        </span>
      </Link>
      {canEdit && (
        <RemoveMember groupId={groupId} groupName={groupName} item={item} />
      )}
    </div>
  )
}

/** Takes an item out of the group after asking, since a slip would quietly
 * break a set (UX-054) */
function RemoveMember({
  groupId,
  groupName,
  item,
}: {
  groupId: number
  groupName: string
  item: Item
}) {
  const { saving, save } = useSaveAndReload()
  const remove = () =>
    save(
      () =>
        setItemGroupMember({
          data: { groupId, itemId: item.id, member: false },
        }),
      `"${item.name}" aus "${groupName}" entfernt`,
    )
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-11 shrink-0"
          disabled={saving}
          aria-label={`${item.name} aus der Gruppe entfernen`}
        >
          <XIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Aus der Gruppe entfernen?</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            „{item.name}“ gehört dann nicht mehr zu „{groupName}“. Das Item
            selbst bleibt. Im Änderungsprotokoll lässt sich das rückgängig
            machen.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Abbrechen</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="destructive" onClick={remove}>
              Entfernen
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
