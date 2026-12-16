import { ActionBarFrame } from "@components/ActionBar"
import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import { Textarea } from "@components/ui/textarea"
import type { Location } from "@server/app/types"
import { CrosshairIcon, FolderInputIcon, ImageIcon } from "lucide-react"
import type { ReactNode } from "react"
import { imageUrl } from "@/src/lib/imageUrls"
import type { Placement } from "./useMoveLocation"

type FieldProps = { value: string; onChange: (value: string) => void }

export function NameField({ value, onChange }: FieldProps) {
  return (
    <div>
      <label htmlFor="locationName" className="block text-sm font-medium mb-1">
        Name
      </label>
      <Input
        id="locationName"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

export function DescriptionField({ value, onChange }: FieldProps) {
  return (
    <div>
      <label
        htmlFor="locationDescription"
        className="block text-sm font-medium mb-1"
      >
        Beschreibung
      </label>
      <Textarea
        id="locationDescription"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}

const pathText = (path: Location[]) =>
  path.length > 0 ? path.map((l) => l.name).join(" → ") : "Oberste Ebene"

/** Where the location sits, with the buttons to move it or mark its position */
export function PlacementSection({
  placement,
  parent,
  moveLabel = "Verschieben",
  onMove,
  onChangeMarker,
}: {
  placement: Placement
  parent: Location | null
  moveLabel?: string
  onMove: () => void
  onChangeMarker: () => void
}) {
  return (
    <section aria-labelledby="placement-heading" className="space-y-2">
      <h2 id="placement-heading" className="text-sm font-medium">
        Ort
      </h2>
      <p data-testid="location-parent-path">{pathText(placement.parentPath)}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={onMove}>
          <FolderInputIcon className="w-4 h-4 mr-1" />
          {moveLabel}
        </Button>
        {parent?.imagePath && (
          <Button variant="outline" size="sm" onClick={onChangeMarker}>
            <CrosshairIcon className="w-4 h-4 mr-1" />
            {placement.marker ? "Position ändern" : "Position markieren"}
          </Button>
        )}
      </div>
      {parent?.imagePath && (
        <p className="text-sm text-muted-foreground">
          {placement.marker
            ? `Position auf dem Bild von "${parent.name}" markiert`
            : `Keine Position auf dem Bild von "${parent.name}" markiert`}
        </p>
      )}
    </section>
  )
}

/** The photo: the current one or the newly chosen one, and how to change it */
export function PhotoSection({
  imagePath,
  chosen,
  onChange,
}: {
  imagePath: string | null
  /** A new photo, as image data, saved with the rest */
  chosen: string | null
  onChange: () => void
}) {
  const src = chosen ?? (imagePath && imageUrl("locations", imagePath, "m"))
  return (
    <section aria-labelledby="photo-heading" className="space-y-2">
      <h2 id="photo-heading" className="text-sm font-medium">
        Foto
      </h2>
      {src ? (
        <img
          src={src}
          alt="Foto des Orts"
          className="max-h-48 rounded-md border object-contain"
        />
      ) : (
        <p className="text-muted-foreground">Noch kein Foto</p>
      )}
      {chosen && (
        <p className="text-sm text-muted-foreground">
          Neues Foto, wird beim Speichern übernommen
        </p>
      )}
      <Button variant="outline" size="sm" onClick={onChange}>
        <ImageIcon className="w-4 h-4 mr-1" />
        {src ? "Foto ändern" : "Foto hinzufügen"}
      </Button>
    </section>
  )
}

/** The fields, with saving at the bottom of the screen, within the thumb's reach */
export function EditorForm({
  title,
  saveLabel,
  canSave,
  onSave,
  onCancel,
  children,
}: {
  title: string
  saveLabel: string
  canSave: boolean
  onSave: () => void
  onCancel: () => void
  children: ReactNode
}) {
  return (
    <StepPage>
      <h1 className="text-2xl font-bold mb-6">{title}</h1>
      <div className="space-y-6 pb-6">{children}</div>
      <ActionBarFrame>
        <Button variant="outline" className="h-12 flex-1" onClick={onCancel}>
          Abbrechen
        </Button>
        <Button className="h-12 flex-1" onClick={onSave} disabled={!canSave}>
          {saveLabel}
        </Button>
      </ActionBarFrame>
    </StepPage>
  )
}

/**
 * A step of the page, as tall as the screen, so its bar sits at the bottom
 * even when the content is short
 */
export function StepPage({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto -mb-4 flex min-h-[calc(100dvh-var(--app-bar-height)-1rem)] max-w-128 flex-col">
      {children}
    </div>
  )
}
