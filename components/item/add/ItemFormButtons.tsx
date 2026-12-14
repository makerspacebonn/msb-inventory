import { Button } from "@components/ui/button"

/**
 * Saves an edited item; a new item goes on to choosing its location, or is
 * created without one
 */
export function ItemFormButtons({
  isEditing,
  onCreateWithoutLocation,
}: {
  isEditing: boolean
  onCreateWithoutLocation: () => void
}) {
  if (isEditing) return <Button>Speichern</Button>
  return (
    <div className="flex flex-wrap gap-2">
      <Button>Weiter zum Ort</Button>
      <Button type="button" variant="outline" onClick={onCreateWithoutLocation}>
        Ohne Ort erstellen
      </Button>
    </div>
  )
}
