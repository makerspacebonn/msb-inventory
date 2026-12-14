import { Button } from "@components/ui/button"
import type { LocationWithImage } from "@server/app/types"
import { useMemo, useReducer } from "react"
import { imageUrl } from "@/src/lib/imageUrls"
import type { ReviewSource } from "@/src/lib/markerReview"
import type { MarkerUpdate } from "@/src/lib/markerUpdates"
import {
  replaceImageReducer,
  STEP_COUNT,
  startingReview,
  startReplaceImage,
  stepHeading,
} from "@/src/lib/replaceImageFlow"
import { CheckStep } from "./replaceImage/CheckStep"
import { PhotoStep } from "./replaceImage/PhotoStep"
import { PointsStep } from "./replaceImage/PointsStep"

/**
 * Replaces a location's image, in three steps: the new photo, points that
 * match on both images to calculate where the markers go, and a check of
 * the result with the old position of each marker in view
 */
export function ReplaceImageSteps({
  location,
  markers,
  saving,
  onSave,
  onCancel,
}: {
  location: LocationWithImage
  markers: ReviewSource[]
  saving: boolean
  onSave: (image: string, updates: MarkerUpdate[]) => void
  onCancel: () => void
}) {
  const [state, dispatch] = useReducer(replaceImageReducer, startReplaceImage)
  const { step, newImage, pairs, pending } = state
  const byHand = step.kind === "check" && step.byHand

  const oldImage = imageUrl("locations", location.imagePath)
  const initialReview = useMemo(
    () => startingReview(markers, pairs, byHand),
    [markers, pairs, byHand],
  )
  const heading = stepHeading(step)
  const back = () => dispatch({ type: "back" })

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Bild ersetzen: {location.name}</h1>
        <p className="text-muted-foreground">
          Schritt {heading.number} von {STEP_COUNT}: {heading.name}
        </p>
      </div>

      {step.kind === "photo" && (
        <>
          <PhotoStep
            image={newImage}
            onChange={(image) => dispatch({ type: "choose-image", image })}
            onNext={() => dispatch({ type: "to-points" })}
          />
          <Button variant="ghost" onClick={onCancel}>
            Abbrechen
          </Button>
        </>
      )}

      {step.kind === "points" && (
        <PointsStep
          oldImage={oldImage}
          newImage={newImage}
          pairs={pairs}
          pending={pending}
          onTapOld={(at) => dispatch({ type: "tap-old", at })}
          onTapNew={(at) => dispatch({ type: "tap-new", at })}
          onUndo={() => dispatch({ type: "undo-point" })}
          onNext={() => dispatch({ type: "to-check", byHand: false })}
          onByHand={() => dispatch({ type: "to-check", byHand: true })}
          onBack={back}
        />
      )}

      {step.kind === "check" && (
        <CheckStep
          key={step.byHand ? "by-hand" : "calculated"}
          oldImage={oldImage}
          newImage={newImage}
          initial={initialReview}
          saving={saving}
          onSave={(updates) => onSave(newImage, updates)}
          onBack={back}
        />
      )}
    </div>
  )
}
