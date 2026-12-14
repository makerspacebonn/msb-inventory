import { MyCropper } from "@components/form/MyCropper"
import { Button } from "@components/ui/button"

/** Step 1: choose and crop the new photo */
export function PhotoStep({
  image,
  onChange,
  onNext,
}: {
  image: string
  onChange: (image: string) => void
  onNext: () => void
}) {
  return (
    <div className="space-y-4">
      <MyCropper initialImage={image} onChange={onChange} />
      <Button className="w-full sm:w-auto" onClick={onNext} disabled={!image}>
        Weiter
      </Button>
    </div>
  )
}
