import { AddToGroupDialog } from "@components/group/AddToGroupDialog"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"
import {
  EllipsisIcon,
  HandHelpingIcon,
  LayersIcon,
  MapPinOffIcon,
  QrCodeIcon,
  Trash2Icon,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import type { ItemLendings } from "@/src/lib/lending"
import { ItemDeleteDialog } from "./ItemDeleteDialog"
import { ItemLocationDeleteDialog } from "./ItemLocationDeleteDialog"
import { ItemQrDialog } from "./ItemQrDialog"
import { LendDialog } from "./LendDialog"

type Rare = "lend" | "qr" | "group" | "removeLocation" | "delete"

/** The "Mehr" button: the rare actions, each opening its dialog (UX-044) */
export function ItemMoreMenu({
  item,
  baseUrl,
  groupIds,
  lendings,
  onDelete,
  onDeleteLocation,
}: {
  item: Item
  baseUrl: string
  /** Groups the item is in already */
  groupIds: number[]
  /** Someone has it already, so it can't be borrowed */
  lendings: ItemLendings
  onDelete: () => void
  onDeleteLocation: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<Rare | null>(null)
  const dialogProps = (name: Rare) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  })
  const choose = (name: Rare) => {
    setMenuOpen(false)
    setDialog(name)
  }

  return (
    <>
      <Button
        variant="outline"
        className="h-12 w-12"
        aria-label="Mehr"
        onClick={() => setMenuOpen(true)}
      >
        <EllipsisIcon />
      </Button>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mehr</DialogTitle>
            <DialogDescription className="sr-only">
              Weitere Aktionen für dieses Item
            </DialogDescription>
          </DialogHeader>
          <ul className="grid gap-2">
            {/* Now, or later when it's away now (LEND-004) */}
            {item.lendable && (
              <MenuEntry
                icon={<HandHelpingIcon />}
                onClick={() => choose("lend")}
              >
                Ausleihen
              </MenuEntry>
            )}
            <MenuEntry icon={<QrCodeIcon />} onClick={() => choose("qr")}>
              QR-Code und Etikett
            </MenuEntry>
            <MenuEntry icon={<LayersIcon />} onClick={() => choose("group")}>
              Zu Gruppe hinzufügen
            </MenuEntry>
            {item.locationId !== null && (
              <MenuEntry
                icon={<MapPinOffIcon />}
                destructive
                onClick={() => choose("removeLocation")}
              >
                Ort entfernen
              </MenuEntry>
            )}
            <MenuEntry
              icon={<Trash2Icon />}
              destructive
              onClick={() => choose("delete")}
            >
              Item löschen
            </MenuEntry>
          </ul>
        </DialogContent>
      </Dialog>

      <LendDialog item={item} lendings={lendings} {...dialogProps("lend")} />
      <ItemQrDialog item={item} baseUrl={baseUrl} {...dialogProps("qr")} />
      <AddToGroupDialog
        itemId={item.id}
        memberOf={groupIds}
        {...dialogProps("group")}
      />
      <ItemLocationDeleteDialog
        onDeleteLocation={onDeleteLocation}
        {...dialogProps("removeLocation")}
      />
      <ItemDeleteDialog
        itemName={item.name}
        onDelete={onDelete}
        {...dialogProps("delete")}
      />
    </>
  )
}

function MenuEntry({
  icon,
  destructive = false,
  onClick,
  children,
}: {
  icon: ReactNode
  destructive?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <li>
      <Button
        variant="outline"
        className={`h-12 w-full justify-start ${destructive ? "text-destructive" : ""}`}
        onClick={onClick}
      >
        {icon}
        {children}
      </Button>
    </li>
  )
}
