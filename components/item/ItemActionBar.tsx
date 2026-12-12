import { AddToGroupDialog } from "@components/group/AddToGroupDialog"
import { QRCodeLabel } from "@components/QRCodeLabel"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import {
  EllipsisIcon,
  LayersIcon,
  MapPinOffIcon,
  PackageXIcon,
  PencilIcon,
  QrCodeIcon,
  SearchXIcon,
  Trash2Icon,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { setItemMissing, setItemUsedUp } from "@/src/actions/itemActions"
import { useSaveAndReload } from "../useSaveAndReload"
import { ItemDeleteDialog } from "./ItemDeleteDialog"
import { ItemLocationDeleteDialog } from "./ItemLocationDeleteDialog"

type MoreDialog = "qr" | "group" | "removeLocation" | "delete"

/**
 * What logged-in users do with an item, kept at the bottom of the screen
 * (UX-044): the frequent actions as buttons, the rare ones in "Mehr"
 */
export function ItemActionBar({
  item,
  baseUrl,
  groupIds,
  onDelete,
  onDeleteLocation,
}: {
  item: Item
  baseUrl: string
  /** Groups the item is in already */
  groupIds: number[]
  onDelete: () => void
  onDeleteLocation: () => void
}) {
  const { saving, save } = useSaveAndReload()
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<MoreDialog | null>(null)
  const dialogProps = (name: MoreDialog) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  })
  const choose = (name: MoreDialog) => {
    setMenuOpen(false)
    setDialog(name)
  }

  const hasLocation = item.locationId !== null
  // Without a location there is no place where it could be missing
  const canReportMissing = hasLocation && !item.missingSince
  const canReportUsedUp = item.consumable && !item.usedUpSince

  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex gap-2 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_16px_rgb(0_0_0/0.06)]">
      {canReportUsedUp && (
        <ReportButton
          icon={<PackageXIcon />}
          disabled={saving}
          onClick={() =>
            save(
              () => setItemUsedUp({ data: { itemId: item.id, usedUp: true } }),
              "Danke, zum Nachbestellen gemeldet",
            )
          }
        >
          Nachbestellen
        </ReportButton>
      )}
      {canReportMissing && (
        <ReportButton
          icon={<SearchXIcon />}
          variant="outline"
          disabled={saving}
          onClick={() =>
            save(
              () =>
                setItemMissing({ data: { itemId: item.id, missing: true } }),
              "Danke, als vermisst gemeldet",
            )
          }
        >
          Nicht da
        </ReportButton>
      )}
      {/* Next to "Nachbestellen" editing only fits as an icon */}
      <Button
        asChild
        variant={canReportUsedUp ? "outline" : "default"}
        className={canReportUsedUp ? "h-12 w-12" : "h-12 flex-1"}
      >
        <Link
          to="/items/add"
          search={{ itemId: item.id }}
          aria-label={canReportUsedUp ? "Bearbeiten" : undefined}
        >
          <PencilIcon />
          {!canReportUsedUp && "Bearbeiten"}
        </Link>
      </Button>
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
            <MenuEntry icon={<QrCodeIcon />} onClick={() => choose("qr")}>
              QR-Code und Etikett
            </MenuEntry>
            <MenuEntry icon={<LayersIcon />} onClick={() => choose("group")}>
              Zu Gruppe hinzufügen
            </MenuEntry>
            {hasLocation && (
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
    </div>
  )
}

function ReportButton({
  icon,
  variant = "default",
  disabled,
  onClick,
  children,
}: {
  icon: ReactNode
  variant?: "default" | "outline"
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button
      variant={variant}
      className="h-12 flex-1"
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
      {children}
    </Button>
  )
}

function ItemQrDialog({
  item,
  baseUrl,
  open,
  onOpenChange,
}: {
  item: Item
  baseUrl: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>QR-Code und Etikett</DialogTitle>
          <DialogDescription>
            Führt zu dieser Seite. Zum Aufkleben auf das Item.
          </DialogDescription>
        </DialogHeader>
        <QRCodeLabel
          url={`${baseUrl}/i/${item.id}`}
          name={item.name}
          caption={`ID: ${item.id}`}
          printedId={item.id.toString()}
          fileName={`qr-${item.id}-${item.name.replace(/[^a-zA-Z0-9]/g, "-")}`}
        />
      </DialogContent>
    </Dialog>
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
