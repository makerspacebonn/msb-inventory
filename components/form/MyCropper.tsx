import { ImageIcon, PencilIcon } from "lucide-react"
import { type ChangeEvent, useEffect, useRef, useState } from "react"
import { imageUrl } from "@/src/lib/imageUrls"
import { CropDialog, readImageFile, showUnreadablePhoto } from "./CropDialog"

interface MyCropperProps {
  onChange?: (image: string) => void
  existingImagePath?: string
  /** An image cropped earlier, when the form is shown again */
  initialImage?: string
}

export function MyCropper({
  onChange,
  existingImagePath,
  initialImage,
}: MyCropperProps) {
  // The chosen photo while it is being cropped
  const [imageSrc, setImageSrc] = useState<string | null>(null)
  const [croppedImage, setCroppedImage] = useState<string | null>(
    initialImage || null,
  )
  const fileInputRef = useRef<HTMLInputElement>(null)
  // After the crop dialog, focus goes back to the picture's button: the
  // dialog would return it to a button that is gone (UX-042)
  const chooseRef = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (imageSrc || !refocus.current) return
    refocus.current = false
    const frame = requestAnimationFrame(() => chooseRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [imageSrc])

  const onFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      setImageSrc(await readImageFile(file))
    } catch {
      showUnreadablePhoto()
    }
  }

  const chooseImage = () => fileInputRef.current?.click()

  // Show cropper dialog when a new image is selected
  if (imageSrc) {
    return (
      <CropDialog
        imageSrc={imageSrc}
        onCancel={() => {
          refocus.current = true
          setImageSrc(null)
        }}
        onUse={(cropped) => {
          refocus.current = true
          setImageSrc(null)
          setCroppedImage(cropped)
          onChange?.(cropped)
        }}
      />
    )
  }

  // One file field for all states; buttons open it, so the keyboard
  // reaches it too (UX-042)
  const fileInput = (
    <input
      ref={fileInputRef}
      type="file"
      onChange={onFileChange}
      accept="image/*"
      className="hidden"
      aria-label="Bild auswählen"
    />
  )

  const shown = croppedImage
    ? { src: croppedImage, alt: "Gewähltes Bild" }
    : existingImagePath
      ? { src: imageUrl("items", existingImagePath), alt: "Aktuelles Bild" }
      : null

  if (shown) {
    return (
      <div className="flex flex-col items-center">
        <div className="relative">
          <img
            src={shown.src}
            alt={shown.alt}
            className="rounded-2xl max-w-64"
          />
          <button
            ref={chooseRef}
            type="button"
            onClick={chooseImage}
            className="absolute bottom-2 right-2 p-3.5 bg-black/60 hover:bg-black/80 rounded-full text-white transition-colors"
            aria-label="Bild ändern"
            title="Bild ändern"
          >
            <PencilIcon className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        {fileInput}
      </div>
    )
  }

  return (
    <>
      <button
        ref={chooseRef}
        type="button"
        onClick={chooseImage}
        className="flex w-full flex-col items-center gap-3 rounded-lg border border-dashed p-6 text-center hover:border-primary/50 hover:bg-muted/50 transition-colors md:p-12"
      >
        <ImageIcon
          className="size-8 text-muted-foreground"
          aria-hidden="true"
        />
        <span className="text-lg font-medium">Bild wählen</span>
        <span className="text-sm text-muted-foreground">Noch kein Bild</span>
      </button>
      {fileInput}
    </>
  )
}
