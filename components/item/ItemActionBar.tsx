import { AddToGroupDialog } from "@components/group/AddToGroupDialog"
import { QRCodeLabel } from "@components/QRCodeLabel"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Item } from "@server/app/types"
import { Link, useLocation } from "@tanstack/react-router"
import {
  CheckIcon,
  EllipsisIcon,
  LayersIcon,
  MapPinIcon,
  MapPinOffIcon,
  PackageCheckIcon,
  PackageXIcon,
  PencilIcon,
  QrCodeIcon,
  SearchXIcon,
  Trash2Icon,
} from "lucide-react"
import {
  cloneElement,
  type ReactElement,
  type ReactNode,
  useState,
} from "react"
import { setItemMissing, setItemUsedUp } from "@/src/actions/itemActions"
import {
  type BarAction,
  type BarLook,
  barButtons,
} from "@/src/lib/itemBarActions"
import { returnTo } from "@/src/lib/loginReturn"
import { useSaveAndReload } from "../useSaveAndReload"
import { ItemDeleteDialog } from "./ItemDeleteDialog"
import { ItemLocationDeleteDialog } from "./ItemLocationDeleteDialog"

type MoreDialog = "qr" | "group" | "removeLocation" | "delete" | "notHere"

/** A bar button's text and icon, and either what it does or where it leads */
type ButtonDoes = {
  label: string
  icon: ReactElement
} & (
  | { onClick: () => void; link?: never }
  | { link: ReactElement; onClick?: never }
)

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
  const report = (run: () => Promise<unknown>, thanks: string) => ({
    onClick: () => save(run, thanks),
  })
  const itemId = item.id
  // What each button says and does
  const buttons: Record<BarAction, ButtonDoes> = {
    found: {
      label: "Wieder da",
      icon: <CheckIcon />,
      ...report(
        () => setItemMissing({ data: { itemId, missing: false } }),
        "Danke, Meldung entfernt",
      ),
    },
    elsewhere: {
      label: "Woanders",
      icon: <MapPinIcon />,
      link: (
        <Link
          to="/items/$itemId/location/add"
          params={{ itemId: itemId.toString() }}
        />
      ),
    },
    refilled: {
      label: "Wieder aufgefüllt",
      icon: <PackageCheckIcon />,
      ...report(
        () => setItemUsedUp({ data: { itemId, usedUp: false } }),
        "Danke, als aufgefüllt vermerkt",
      ),
    },
    reorder: {
      label: "Nachbestellen",
      icon: <PackageXIcon />,
      ...report(
        () => setItemUsedUp({ data: { itemId, usedUp: true } }),
        "Danke, zum Nachbestellen gemeldet",
      ),
    },
    notHere: {
      label: "Nicht da",
      icon: <SearchXIcon />,
      onClick: () => setDialog("notHere"),
    },
    edit: {
      label: "Bearbeiten",
      icon: <PencilIcon />,
      link: <Link to="/items/add" search={{ itemId }} />,
    },
  }

  return (
    <ActionBarFrame>
      {barButtons({
        missing: item.missingSince !== null,
        usedUp: item.usedUpSince !== null,
        consumable: item.consumable,
        hasLocation,
      }).map(({ action, look }) => (
        <BarButtonView
          key={action}
          look={look}
          does={buttons[action]}
          disabled={saving}
        />
      ))}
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
      <NotHereDialog
        item={item}
        disabled={saving}
        onMissing={() =>
          save(
            () => setItemMissing({ data: { itemId, missing: true } }),
            "Danke, als vermisst gemeldet",
          ).then(() => setDialog(null))
        }
        {...dialogProps("notHere")}
      />
      <ItemDeleteDialog
        itemName={item.name}
        onDelete={onDelete}
        {...dialogProps("delete")}
      />
    </ActionBarFrame>
  )
}

/** Kept at the bottom of the screen while scrolling */
function ActionBarFrame({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-auto flex items-center gap-2 border-t bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_16px_rgb(0_0_0/0.06)]">
      {children}
    </div>
  )
}

/** Visitors can't report; they learn that logging in lets them (UX-047) */
export function VisitorBar() {
  const { href } = useLocation()
  return (
    <ActionBarFrame>
      <p className="min-w-0 flex-1 text-sm">
        Nicht da oder leer? Melde dich an, dann kannst du es melden.
      </p>
      <Button asChild variant="outline" className="h-11">
        <Link to="/login" search={returnTo(href)}>
          Anmelden
        </Link>
      </Button>
    </ActionBarFrame>
  )
}

function BarButtonView({
  look,
  does,
  disabled,
}: {
  look: BarLook
  does: ButtonDoes
  disabled: boolean
}) {
  const content = (
    <>
      {does.icon}
      {look !== "icon" && does.label}
    </>
  )
  return (
    <Button
      asChild={does.link !== undefined}
      variant={look === "primary" ? "default" : "outline"}
      className={look === "icon" ? "h-12 w-12" : "h-12 flex-1"}
      aria-label={look === "icon" ? does.label : undefined}
      disabled={does.link ? undefined : disabled}
      onClick={does.onClick}
    >
      {does.link ? cloneElement(does.link, {}, content) : content}
    </Button>
  )
}

/** "Nicht da" asks first: lost, or only put somewhere else (UX-047) */
function NotHereDialog({
  item,
  disabled,
  onMissing,
  open,
  onOpenChange,
}: {
  item: Item
  disabled: boolean
  onMissing: () => void
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const place = item.locationChain?.[0]?.name
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">
            {place ? `Nicht in ${place}?` : "Nicht da?"}
          </DialogTitle>
          <DialogDescription>Sag kurz, was los ist.</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-2">
          <li>
            <ChoiceButton
              icon={<SearchXIcon />}
              label="Ich finde es nicht"
              hint="Als vermisst melden, alle sehen das"
              disabled={disabled}
              onClick={onMissing}
            />
          </li>
          <li>
            <ChoiceButton
              icon={<MapPinIcon />}
              label="Es liegt woanders"
              hint="Neuen Ort wählen, mit Foto-Markierung"
              link={
                <Link
                  to="/items/$itemId/location/add"
                  params={{ itemId: item.id.toString() }}
                />
              }
            />
          </li>
        </ul>
        <DialogClose asChild>
          <Button variant="ghost" className="h-11">
            Abbrechen
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}

function ChoiceButton({
  icon,
  label,
  hint,
  disabled,
  onClick,
  link,
}: {
  icon: ReactElement
  label: string
  hint: string
  disabled?: boolean
  onClick?: () => void
  link?: ReactElement
}) {
  const content = (
    <>
      {icon}
      <span className="grid min-w-0 text-left">
        <span className="font-semibold">{label}</span>
        <span className="text-sm font-normal whitespace-normal text-muted-foreground">
          {hint}
        </span>
      </span>
    </>
  )
  return (
    <Button
      asChild={link !== undefined}
      variant="outline"
      className="h-auto min-h-14 w-full justify-start py-2"
      disabled={disabled}
      onClick={onClick}
    >
      {link ? cloneElement(link, {}, content) : content}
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
