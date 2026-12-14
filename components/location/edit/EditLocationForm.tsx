import { Button } from "@components/ui/button"
import { Input } from "@components/ui/input"
import { Textarea } from "@components/ui/textarea"
import type { Location } from "@server/app/types"
import {
  CheckIcon,
  ChevronLeftIcon,
  CrosshairIcon,
  FolderInputIcon,
} from "lucide-react"
import type { Placement } from "./useMoveLocation"

/** Step: the form with name, description, place, and the save button */
export function EditLocationForm({
  name,
  onNameChange,
  description,
  onDescriptionChange,
  placement,
  parent,
  isSaving,
  onMove,
  onChangeMarker,
  onSave,
  onCancel,
}: {
  name: string
  onNameChange: (name: string) => void
  description: string
  onDescriptionChange: (description: string) => void
  placement: Placement
  parent: Location | null
  isSaving: boolean
  onMove: () => void
  onChangeMarker: () => void
  onSave: () => void
  onCancel: () => void
}) {
  return (
    <div className="max-w-128 mx-auto p-4">
      <div className="flex items-center gap-2 mb-4">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <ChevronLeftIcon className="w-4 h-4 mr-1" />
          Abbrechen
        </Button>
      </div>
      <h1 className="text-2xl font-bold mb-6">Location bearbeiten</h1>

      <div className="space-y-6">
        <NameField value={name} onChange={onNameChange} />
        <DescriptionField value={description} onChange={onDescriptionChange} />
        <PlacementSection
          placement={placement}
          parent={parent}
          onMove={onMove}
          onChangeMarker={onChangeMarker}
        />
        <Button onClick={onSave} disabled={!name.trim() || isSaving}>
          <CheckIcon className="w-4 h-4 mr-1" />
          Speichern
        </Button>
      </div>
    </div>
  )
}

type FieldProps = { value: string; onChange: (value: string) => void }

function NameField({ value, onChange }: FieldProps) {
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

function DescriptionField({ value, onChange }: FieldProps) {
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
function PlacementSection({
  placement,
  parent,
  onMove,
  onChangeMarker,
}: {
  placement: Placement
  parent: Location | null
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
          Verschieben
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
