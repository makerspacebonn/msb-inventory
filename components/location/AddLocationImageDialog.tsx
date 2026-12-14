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
  DialogTrigger,
} from "@components/ui/dialog"
import type { Location } from "@server/app/types"
import { ImagePlusIcon } from "lucide-react"
import { useState } from "react"
import { updateLocation } from "@/src/actions/locationActions"
import { showError } from "@/src/lib/showError"

/** Adds an image to a location that has none, or no markers on it */
export function AddLocationImageDialog({
  location,
  onSaved,
}: {
  location: Location
  onSaved: () => Promise<unknown>
}) {
  const [newImage, setNewImage] = useState("")
  const [isOpen, setIsOpen] = useState(false)

  const save = async () => {
    if (!newImage) return
    try {
      await updateLocation({ data: { id: location.id, image: newImage } })
    } catch (error) {
      showError(error, "Das Bild konnte nicht gespeichert werden.")
      return
    }
    setNewImage("")
    setIsOpen(false)
    await onSaved()
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label="Bild hinzufügen">
          <ImagePlusIcon className="w-4 h-4" />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Bild hinzufügen</DialogTitle>
          <DialogDescription>
            Füge ein Bild zu "{location.name}" hinzu.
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
