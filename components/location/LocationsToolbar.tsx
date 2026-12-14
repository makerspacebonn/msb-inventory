import { ConfirmDialog } from "@components/ConfirmDialog"
import {
  LabelSheetItemsButton,
  LabelSheetSubtreeButton,
  LabelSheetToggle,
} from "@components/labels/LabelSheetButtons"
import { PrintLabelDialog } from "@components/PrintLabelDialog"
import { Button } from "@components/ui/button"
import type { Location } from "@server/app/types"
import { Link } from "@tanstack/react-router"
import {
  ImagePlusIcon,
  PencilIcon,
  PrinterIcon,
  Trash2Icon,
} from "lucide-react"
import { locationLabel } from "@/src/lib/labelContent"
import { AddLocationImageDialog } from "./AddLocationImageDialog"

/** The small buttons next to the shown location's name, for logged-in users */
export function LocationsToolbar({
  location,
  baseUrl,
  hasMarkers,
  canDelete,
  onImageSaved,
  onDelete,
}: {
  location: Location
  baseUrl: string
  hasMarkers: boolean
  canDelete: boolean
  onImageSaved: () => Promise<unknown>
  onDelete: () => Promise<boolean | undefined>
}) {
  return (
    <>
      <LabelSheetToggle kind="location" id={location.id} name={location.name} />
      <LabelSheetSubtreeButton locationId={location.id} />
      <LabelSheetItemsButton locationId={location.id} />
      {/* Its own action, apart from the QR code (UX-060) */}
      <PrintLabelDialog
        label={locationLabel(location, baseUrl)}
        trigger={
          <Button
            variant="outline"
            size="sm"
            aria-label="Etikett drucken"
            title="Etikett drucken"
          >
            <PrinterIcon className="w-4 h-4" />
          </Button>
        }
      />
      <EditLink locationId={location.id} />
      {/* With markers on the image, they have to move with it */}
      {location.imagePath && hasMarkers ? (
        <ReplaceImageLink locationId={location.id} />
      ) : (
        <AddLocationImageDialog location={location} onSaved={onImageSaved} />
      )}
      {canDelete && <DeleteLocation name={location.name} onDelete={onDelete} />}
    </>
  )
}

function EditLink({ locationId }: { locationId: number }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <Link
        to="/locations/$locationId/edit"
        params={{ locationId: locationId.toString() }}
        aria-label="Location bearbeiten"
      >
        <PencilIcon className="w-4 h-4" />
      </Link>
    </Button>
  )
}

function ReplaceImageLink({ locationId }: { locationId: number }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <Link
        to="/locations/$locationId/image"
        params={{ locationId: locationId.toString() }}
        aria-label="Bild ersetzen"
      >
        <ImagePlusIcon className="w-4 h-4" />
      </Link>
    </Button>
  )
}

function DeleteLocation({
  name,
  onDelete,
}: {
  name: string
  onDelete: () => Promise<boolean | undefined>
}) {
  return (
    <ConfirmDialog
      title="Location löschen?"
      description={`„${name}“ wird gelöscht. Im Änderungsprotokoll lässt sich das rückgängig machen.`}
      confirmLabel="Löschen"
      onConfirm={onDelete}
      trigger={
        <Button variant="outline" size="sm" aria-label="Location löschen">
          <Trash2Icon className="w-4 h-4 text-destructive" />
        </Button>
      }
    />
  )
}
