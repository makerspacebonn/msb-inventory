import { ConfirmDialog } from "@components/ConfirmDialog"
import { AddToGroupDialog } from "@components/group/AddToGroupDialog"
import { PrintLabelDialog } from "@components/PrintLabelDialog"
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
  ListCheckIcon,
  ListPlusIcon,
  MapPinOffIcon,
  PrinterIcon,
  QrCodeIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"
import { type ReactNode, useState } from "react"
import { toast } from "sonner"
import { useLabelSheet } from "@/src/context/LabelSheetContext"
import { useLendingList } from "@/src/hooks/useLendingList"
import { itemLabel } from "@/src/lib/labelContent"
import type { ItemLendings } from "@/src/lib/lending"
import { ItemQrDialog } from "./ItemQrDialog"
import { type ItemSet, LendDialog } from "./LendDialog"

type Rare = "lend" | "print" | "qr" | "group" | "removeLocation" | "delete"

/** The "Mehr" button: the rare actions, each opening its dialog (UX-044) */
export function ItemMoreMenu({
  item,
  baseUrl,
  groupIds,
  lendings,
  sets,
  onDelete,
  onDeleteLocation,
}: {
  item: Item
  baseUrl: string
  /** Groups the item is in already */
  groupIds: number[]
  /** Someone has it already, so it can't be borrowed */
  lendings: ItemLendings
  sets: ItemSet[]
  onDelete: () => Promise<boolean>
  onDeleteLocation: () => Promise<boolean>
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<Rare | null>(null)
  const label = itemLabel(item, baseUrl)
  const lendingList = useLendingList()
  const collected = lendingList.has(item.id)
  const labelSheet = useLabelSheet()
  const onSheet = labelSheet.has("item", item.id)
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
            {/* To lend several together, e.g. for an event (LEND-006) */}
            {item.lendable && (
              <MenuEntry
                icon={collected ? <ListCheckIcon /> : <ListPlusIcon />}
                onClick={() => {
                  setMenuOpen(false)
                  lendingList.toggle(item.id)
                  toast.success(
                    collected
                      ? "Nicht mehr zum Ausleihen gesammelt"
                      : "Zum Ausleihen gesammelt: im Menü unter „Ausleihliste“",
                  )
                }}
              >
                {collected
                  ? "Nicht mehr zum Ausleihen sammeln"
                  : "Zum Ausleihen sammeln"}
              </MenuEntry>
            )}
            {/* For printing several at once on the label page */}
            <MenuEntry
              icon={onSheet ? <ListCheckIcon /> : <TagIcon />}
              onClick={() => {
                setMenuOpen(false)
                if (onSheet) labelSheet.remove("item", item.id)
                else
                  labelSheet.add([
                    { kind: "item", id: item.id, name: item.name },
                  ])
                toast.success(
                  onSheet
                    ? "Nicht mehr für Etiketten gesammelt"
                    : "Für Etiketten gesammelt: im Menü unter „Etiketten drucken“",
                )
              }}
            >
              {onSheet
                ? "Nicht mehr für Etiketten sammeln"
                : "Für Etiketten sammeln"}
            </MenuEntry>
            {/* Printing and the QR code are separate actions (UX-060) */}
            <MenuEntry icon={<PrinterIcon />} onClick={() => choose("print")}>
              Etikett drucken
            </MenuEntry>
            <MenuEntry icon={<QrCodeIcon />} onClick={() => choose("qr")}>
              QR-Code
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

      <LendDialog
        item={item}
        lendings={lendings}
        sets={sets}
        {...dialogProps("lend")}
      />
      <PrintLabelDialog label={label} {...dialogProps("print")} />
      <ItemQrDialog label={label} {...dialogProps("qr")} />
      <AddToGroupDialog
        itemId={item.id}
        memberOf={groupIds}
        {...dialogProps("group")}
      />
      <ConfirmDialog
        title="Ort entfernen?"
        description="Das Item ist danach keinem Ort mehr zugeordnet. Im Änderungsprotokoll lässt sich das rückgängig machen."
        confirmLabel="Entfernen"
        onConfirm={onDeleteLocation}
        {...dialogProps("removeLocation")}
      />
      <ConfirmDialog
        title="Item löschen?"
        description={`„${item.name}“ wird gelöscht. Im Änderungsprotokoll lässt sich das rückgängig machen.`}
        confirmLabel="Löschen"
        onConfirm={onDelete}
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
