import { MyCropper } from "@components/form/MyCropper"
import type { Location } from "@server/app/types"
import {
  DescriptionField,
  EditorForm,
  NameField,
} from "./edit/LocationFormParts"

type CreateLocationFormProps = {
  locationPath: Location[]
  name: string
  onNameChange: (name: string) => void
  description: string
  onDescriptionChange: (description: string) => void
  image: string
  onImageChange: (image: string) => void
  onSubmit: () => void
  onCancel: () => void
}

/**
 * A new place while choosing where an item goes. Looks like the page for
 * creating and editing places (UX-080), and stays within the picker
 */
export function CreateLocationForm({
  locationPath,
  name,
  onNameChange,
  description,
  onDescriptionChange,
  image,
  onImageChange,
  onSubmit,
  onCancel,
}: CreateLocationFormProps) {
  const parentLocation = locationPath.at(-1) ?? null

  return (
    <EditorForm
      title="Neuer Ort"
      // The marker step only exists when the parent has an image
      saveLabel={
        parentLocation?.imagePath ? "Weiter zur Markierung" : "Anlegen"
      }
      canSave={name.trim() !== ""}
      onSave={onSubmit}
      onCancel={onCancel}
    >
      {parentLocation && (
        <p className="text-muted-foreground">
          In: {locationPath.map((loc) => loc.name).join(" → ")}
        </p>
      )}
      <NameField value={name} onChange={onNameChange} />
      <DescriptionField value={description} onChange={onDescriptionChange} />
      <section aria-label="Foto" className="space-y-2">
        <h2 className="text-sm font-medium">Foto</h2>
        <MyCropper initialImage={image} onChange={onImageChange} />
      </section>
    </EditorForm>
  )
}
