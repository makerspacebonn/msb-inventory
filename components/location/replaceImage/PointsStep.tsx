import { ActionBarFrame } from "@components/ActionBar"
import { Button } from "@components/ui/button"
import { ChevronLeftIcon, Undo2Icon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Point, PointPair } from "@/src/lib/markerTransform"
import { pointsGuidance, RECOMMENDED_POINTS } from "@/src/lib/replaceImageFlow"
import { ImagePane, Overlay } from "./ImagePane"

function NumberedPoint({ at, number }: { at: Point; number: number }) {
  return (
    <Overlay
      at={at}
      className="h-6 w-6 border-2 border-white bg-black/80 text-sm font-bold text-white"
    >
      {number}
    </Overlay>
  )
}

function NumberedPoints({
  points,
  pending,
}: {
  points: Point[]
  pending?: { at: Point; number: number } | null
}) {
  return (
    <>
      {points.map((point, i) => (
        <NumberedPoint
          key={`${point.x},${point.y}`}
          at={point}
          number={i + 1}
        />
      ))}
      {pending && <NumberedPoint at={pending.at} number={pending.number} />}
    </>
  )
}

/**
 * Step 2: spots that match on both images, tapped first on the old image,
 * then on the new one
 */
export function PointsStep({
  oldImage,
  newImage,
  pairs,
  pending,
  onTapOld,
  onTapNew,
  onUndo,
  onNext,
  onByHand,
  onBack,
}: {
  oldImage: string
  newImage: string
  pairs: PointPair[]
  /** The spot tapped on the old image, waiting for its match on the new one */
  pending: Point | null
  onTapOld: (point: Point) => void
  onTapNew: (point: Point) => void
  onUndo: () => void
  onNext: () => void
  onByHand: () => void
  onBack: () => void
}) {
  const guidance = pointsGuidance(pairs, pending)

  return (
    <>
      <div className="space-y-4 pb-6">
        <p role="status">{guidance.instruction}</p>
        {guidance.problem && (
          <p role="alert" className="text-sm text-destructive">
            {guidance.problem} Nimm den letzten Punkt zurück und wähle eine
            andere Stelle.
          </p>
        )}
        {guidance.suggestMore && (
          <p className="text-sm text-muted-foreground">
            Mit {RECOMMENDED_POINTS} Punkten wird es genauer, wenn das neue Foto
            aus einem anderen Winkel stammt.
          </p>
        )}

        {/* On phones the image to tap is large and the other one small, so
          both fit on the screen */}
        <div className="flex flex-col gap-4 sm:grid sm:grid-cols-2">
          <div className={cn(pending && "w-32 sm:w-full")}>
            <p className="mb-1 text-sm font-medium">Altes Bild</p>
            <ImagePane
              src={oldImage}
              label="Altes Bild"
              onTap={pending ? undefined : onTapOld}
            >
              <NumberedPoints
                points={pairs.map((pair) => pair.from)}
                pending={pending && { at: pending, number: guidance.number }}
              />
            </ImagePane>
          </div>
          <div className={cn(!pending && "w-32 sm:w-full")}>
            <p className="mb-1 text-sm font-medium">Neues Bild</p>
            <ImagePane
              src={newImage}
              label="Neues Bild"
              onTap={pending ? onTapNew : undefined}
            >
              <NumberedPoints points={pairs.map((pair) => pair.to)} />
            </ImagePane>
          </div>
        </div>

        <Button variant="outline" onClick={onUndo} disabled={!guidance.canUndo}>
          <Undo2Icon className="h-4 w-4" />
          Punkt zurücknehmen
        </Button>

        <div className="border-t pt-4">
          <p className="mb-2 text-sm text-muted-foreground">
            Sieht der Ort ganz anders aus? Dann setze die Marker selbst,
            ausgehend von ihren alten Positionen.
          </p>
          <Button variant="outline" onClick={onByHand}>
            Marker von Hand setzen
          </Button>
        </div>
      </div>
      <ActionBarFrame>
        <Button variant="outline" className="h-12 flex-1" onClick={onBack}>
          <ChevronLeftIcon className="h-4 w-4" />
          Zurück
        </Button>
        <Button
          className="h-12 flex-1"
          onClick={onNext}
          disabled={!guidance.canGoOn}
        >
          Weiter
        </Button>
      </ActionBarFrame>
    </>
  )
}
