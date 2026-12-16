import { ActionBarFrame, VisitorBar } from "@components/ActionBar"
import { ConfirmDialog } from "@components/ConfirmDialog"
import { ItemQrDialog } from "@components/item/ItemQrDialog"
import {
  addItemsInLocation,
  addLocationSubtree,
} from "@components/labels/LabelSheetButtons"
import { MenuEntry, MoreMenu } from "@components/MoreMenu"
import { PrintLabelDialog } from "@components/PrintLabelDialog"
import { Button } from "@components/ui/button"
import type { Location } from "@server/app/types"
import { Link, useNavigate } from "@tanstack/react-router"
import {
  ImagePlusIcon,
  ListCheckIcon,
  ListTreeIcon,
  PackageIcon,
  PackagePlusIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  QrCodeIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { useLabelSheet } from "@/src/context/LabelSheetContext"
import { locationLabel } from "@/src/lib/labelContent"
import { AddLocationImageDialog } from "./AddLocationImageDialog"
import type { ExistingMarker } from "./LocationMarkers"
import { PutAwayDialog } from "./PutAwayDialog"

type LocationActionsProps = {
  location: Location
  baseUrl: string
  /** What is marked on its photo, to mark a put-away item among them */
  markers: ExistingMarker[]
  /** Why it can't be deleted yet, or null */
  deleteBlockedBecause: string | null
  onStartCreate: () => void
  onImageSaved: () => Promise<unknown>
  onDelete: () => Promise<boolean | undefined>
}

/**
 * What members do with a location (UX-076): "Bearbeiten" and "Mehr" at the
 * bottom of the screen on a phone, next to the heading on a computer
 */
export function LocationActionBar(props: LocationActionsProps) {
  return (
    <ActionBarFrame className="md:hidden">
      <PutAwayButton {...props} className="h-12 flex-1" />
      <EditButton locationId={props.location.id} className="h-12 flex-1" />
      <LocationMoreMenu {...props} buttonClassName="h-12 w-12" />
    </ActionBarFrame>
  )
}

/** The same actions next to the heading, on a computer */
export function LocationHeadingActions(props: LocationActionsProps) {
  return (
    <div className="hidden gap-2 md:flex">
      <PutAwayButton {...props} className="h-11" />
      <EditButton locationId={props.location.id} className="h-11" />
      <LocationMoreMenu {...props} buttonClassName="size-11" />
    </div>
  )
}

/** For visitors: logging in lets them change places */
export function LocationVisitorBar() {
  return (
    <VisitorBar>
      Melde dich an, um Dinge einzuräumen und Orte zu bearbeiten.
    </VisitorBar>
  )
}

function EditButton({
  locationId,
  className,
}: {
  locationId: number
  className: string
}) {
  return (
    <Button asChild variant="outline" className={className}>
      <Link
        to="/locations/$locationId/edit"
        params={{ locationId: locationId.toString() }}
      >
        <PencilIcon />
        Bearbeiten
      </Link>
    </Button>
  )
}

/** "Einräumen": the main action at a place (UX-079) */
function PutAwayButton({
  location,
  markers,
  className,
}: LocationActionsProps & { className: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button className={className} onClick={() => setOpen(true)}>
        <PackagePlusIcon />
        Einräumen
      </Button>
      <PutAwayDialog
        location={location}
        markers={markers}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  )
}

type Rare = "image" | "print" | "qr" | "delete"

/** The rare actions, each opening its dialog or starting right away */
function LocationMoreMenu({
  location,
  baseUrl,
  markers,
  deleteBlockedBecause,
  onStartCreate,
  onImageSaved,
  onDelete,
  buttonClassName,
}: LocationActionsProps & { buttonClassName: string }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [dialog, setDialog] = useState<Rare | null>(null)
  const navigate = useNavigate()
  const labelSheet = useLabelSheet()
  const onSheet = labelSheet.has("location", location.id)
  const label = locationLabel(location, baseUrl)
  const dialogProps = (name: Rare) => ({
    open: dialog === name,
    onOpenChange: (open: boolean) => setDialog(open ? name : null),
  })
  const choose = (name: Rare) => {
    setMenuOpen(false)
    setDialog(name)
  }
  const run = (action: () => unknown) => () => {
    setMenuOpen(false)
    action()
  }
  const locationId = location.id
  // With markers on the image, they have to move with it
  const replacesImage = location.imagePath !== null && markers.length > 0

  return (
    <>
      <MoreMenu
        description="Weitere Aktionen für diesen Ort"
        open={menuOpen}
        onOpenChange={setMenuOpen}
        buttonClassName={buttonClassName}
      >
        <MenuEntry icon={<PlusIcon />} onClick={run(onStartCreate)}>
          Neuer Unterort
        </MenuEntry>
        <MenuEntry
          icon={<PackagePlusIcon />}
          onClick={run(() =>
            navigate({ to: "/items/add", search: { in: locationId } }),
          )}
        >
          Neues Item hier anlegen
        </MenuEntry>
        <MenuEntry
          icon={<ImagePlusIcon />}
          onClick={
            replacesImage
              ? run(() =>
                  navigate({
                    to: "/locations/$locationId/image",
                    params: { locationId: locationId.toString() },
                  }),
                )
              : () => choose("image")
          }
        >
          {location.imagePath ? "Bild ersetzen" : "Bild hinzufügen"}
        </MenuEntry>
        {/* Printing and the QR code are separate actions (UX-060) */}
        <MenuEntry icon={<PrinterIcon />} onClick={() => choose("print")}>
          Etikett drucken
        </MenuEntry>
        <MenuEntry icon={<QrCodeIcon />} onClick={() => choose("qr")}>
          QR-Code
        </MenuEntry>
        {/* For printing several at once on the label page (UX-074) */}
        <MenuEntry
          icon={onSheet ? <ListCheckIcon /> : <TagIcon />}
          onClick={run(() => {
            if (onSheet) labelSheet.remove("location", locationId)
            else
              labelSheet.add([
                { kind: "location", id: locationId, name: location.name },
              ])
            toast.success(
              onSheet
                ? "Nicht mehr für Etiketten gesammelt"
                : "Für Etiketten gesammelt: im Menü unter „Etiketten drucken“",
            )
          })}
        >
          {onSheet
            ? "Nicht mehr für Etiketten sammeln"
            : "Für Etiketten sammeln"}
        </MenuEntry>
        <MenuEntry
          icon={<ListTreeIcon />}
          onClick={run(() => addLocationSubtree(locationId, labelSheet.add))}
        >
          Mit Unterorten für Etiketten sammeln
        </MenuEntry>
        <MenuEntry
          icon={<PackageIcon />}
          onClick={run(() => addItemsInLocation(locationId, labelSheet.add))}
        >
          Alle Items darin für Etiketten sammeln
        </MenuEntry>
        <MenuEntry
          icon={<Trash2Icon />}
          destructive
          blockedBecause={deleteBlockedBecause}
          onClick={() => choose("delete")}
        >
          Ort löschen
        </MenuEntry>
      </MoreMenu>

      <AddLocationImageDialog
        location={location}
        onSaved={onImageSaved}
        {...dialogProps("image")}
      />
      <PrintLabelDialog label={label} {...dialogProps("print")} />
      <ItemQrDialog label={label} {...dialogProps("qr")} />
      <ConfirmDialog
        title="Ort löschen?"
        description={`„${location.name}“ wird gelöscht. Im Änderungsprotokoll lässt sich das rückgängig machen.`}
        confirmLabel="Löschen"
        onConfirm={onDelete}
        {...dialogProps("delete")}
      />
    </>
  )
}
