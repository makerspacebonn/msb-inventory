import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@components/ui/dialog"
import { useState } from "react"
import Cropper, { type Area } from "react-easy-crop"
import { toast } from "sonner"
import { getCroppedImg } from "./-canvasUtils"

/** For a chosen file that can't be read or shown as an image */
export function showUnreadablePhoto() {
  toast.error(
    "Das Foto konnte nicht geöffnet werden. Es ist zu groß oder kein Bild, das dieser Browser kennt. Nimm ein anderes oder kleineres Foto.",
  )
}

/** Crops a chosen image to a square; `onUse` gets the result as data URL */
export function CropDialog({
  imageSrc,
  onCancel,
  onUse,
  onUseWhole,
}: {
  imageSrc: string
  onCancel: () => void
  onUse: (croppedImage: string) => void
  /** Offers to take the whole image, uncropped */
  onUseWhole?: () => void
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [rotation, setRotation] = useState(0)
  const [zoom, setZoom] = useState(1)
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)

  const use = async () => {
    // The crop area is reported once the cropper has measured the image
    if (!croppedAreaPixels) return
    try {
      const cropped = await getCroppedImg(imageSrc, croppedAreaPixels, rotation)
      if (!cropped) {
        toast.error("Das Bild konnte nicht zugeschnitten werden.")
        return
      }
      onUse(cropped)
    } catch (e) {
      console.error(e)
      toast.error("Das Bild konnte nicht zugeschnitten werden.")
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Bild zuschneiden</DialogTitle>
          <DialogDescription>Wähle den Bildausschnitt aus.</DialogDescription>
        </DialogHeader>
        {/* The library's crop area takes the arrow keys but has no name */}
        <fieldset
          aria-describedby="crop-keys"
          className="relative h-[400px] w-full"
        >
          <legend className="sr-only">Bildausschnitt</legend>
          <Cropper
            image={imageSrc}
            mediaProps={{
              onError: () => {
                showUnreadablePhoto()
                onCancel()
              },
            }}
            crop={crop}
            rotation={rotation}
            zoom={zoom}
            aspect={1}
            onCropChange={setCrop}
            onRotationChange={setRotation}
            onCropComplete={(_area, pixels) => setCroppedAreaPixels(pixels)}
            onZoomChange={setZoom}
          />
        </fieldset>
        <p id="crop-keys" className="text-sm text-muted-foreground">
          Ziehen oder mit den Pfeiltasten verschieben.
        </p>
        <label className="grid gap-1">
          <span className="text-sm font-medium">Vergrößerung</span>
          <input
            type="range"
            min={1}
            max={3}
            step={0.1}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="h-11 w-full accent-primary"
          />
        </label>
        <DialogFooter className="sm:justify-start">
          <Button type="button" variant="secondary" onClick={onCancel}>
            Abbrechen
          </Button>
          {onUseWhole && (
            <Button type="button" variant="outline" onClick={onUseWhole}>
              Ganzes Foto
            </Button>
          )}
          <Button type="button" onClick={use} disabled={!croppedAreaPixels}>
            Nutzen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Reads a chosen file as data URL, for the crop dialog */
export function readImageFile(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener("load", () => resolve(reader.result as string))
    reader.addEventListener("error", () => reject(reader.error))
    reader.readAsDataURL(file)
  })
}
