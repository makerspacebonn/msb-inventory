import { MyCropper } from "@components/form/MyCropper"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import type { Location } from "@server/app/types"
import { useState } from "react"
import { updateLocation } from "@/src/actions/locationActions"
import { showError } from "@/src/lib/showError"

/** Adds an image to a location, or replaces one without markers on it */
export function AddLocationImageDialog({
  location,
  onSaved,
  open,
  onOpenChange,
}: {
  location: Location
  onSaved: () => Promise<unknown>
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [newImage, setNewImage] = useState("")
  const title = location.imagePath ? "Bild ersetzen" : "Bild hinzufügen"

  const save = async () => {
    if (!newImage) return
    try {
      await updateLocation({ data: { id: location.id, image: newImage } })
    } catch (error) {
      showError(error, "Das Bild konnte nicht gespeichert werden.")
      return
    }
    setNewImage("")
    onOpenChange(false)
    await onSaved()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {location.imagePath
              ? `Ersetzt das Bild von „${location.name}“.`
              : `Füge ein Bild zu „${location.name}“ hinzu.`}
          </DialogDescription>
        </DialogHeader>
        <div className="py-4">
          <MyCropper onChange={(image) => setNewImage(image)} />
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Abbrechen</Button>
          </DialogClose>
          <Button onClick={save} disabled={!newImage}>
            Speichern
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
