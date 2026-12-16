import { ActionBarFrame } from "@components/ActionBar"
import { MyCropper } from "@components/form/MyCropper"
import { Button } from "@components/ui/button"

/** Step 1: choose and crop the new photo */
export function PhotoStep({
  image,
  onChange,
  onNext,
  onCancel,
}: {
  image: string
  onChange: (image: string) => void
  onNext: () => void
  onCancel: () => void
}) {
  return (
    <>
      <div className="space-y-4 pb-6">
        <MyCropper initialImage={image} onChange={onChange} />
      </div>
      <ActionBarFrame>
        <Button variant="outline" className="h-12 flex-1" onClick={onCancel}>
          Abbrechen
        </Button>
        <Button className="h-12 flex-1" onClick={onNext} disabled={!image}>
          Weiter
        </Button>
      </ActionBarFrame>
    </>
  )
}
