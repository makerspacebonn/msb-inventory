import { Button } from "@components/ui/button"

/**
 * Saves an edited item; a new item goes on to choosing its location, or is
 * created without one. Added from a place, it goes there (UX-079)
 */
export function ItemFormButtons({
  isEditing,
  placeName,
  onChooseOtherPlace,
  onCreateWithoutLocation,
}: {
  isEditing: boolean
  /** The place it is added from */
  placeName?: string
  onChooseOtherPlace: () => void
  onCreateWithoutLocation: () => void
}) {
  if (isEditing) return <Button>Speichern</Button>
  if (placeName)
    return (
      <div className="flex flex-wrap gap-2">
        <Button>In „{placeName}“ ablegen</Button>
        <Button type="button" variant="outline" onClick={onChooseOtherPlace}>
          Anderen Ort wählen
        </Button>
      </div>
    )
  return (
    <div className="flex flex-wrap gap-2">
      <Button>Weiter zum Ort</Button>
      <Button type="button" variant="outline" onClick={onCreateWithoutLocation}>
        Ohne Ort erstellen
      </Button>
    </div>
  )
}
