import { useEffect, useRef, useState } from "react"
import type { LabelContent } from "@/src/lib/labelRender/labelBitmap"

// Shows the label exactly as the printer gets it: the same renderer runs
// here and on the server, so the pixels are the same
export function LabelPreview({
  content,
  widthPx,
  heightPx,
}: {
  content: LabelContent
  widthPx: number
  heightPx: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const { link, id, name } = content

  useEffect(() => {
    let cancelled = false
    // Loaded on demand: keeps the QR encoder out of the page bundle
    import("@/src/lib/labelRender/labelBitmap").then(({ renderLabel }) => {
      if (cancelled) return
      const result = renderLabel({ link, id, name }, { widthPx, heightPx })
      const canvas = canvasRef.current
      if (!result.ok) {
        setProblem(
          result.reason === "unsupported_size"
            ? "Das Label passt nicht auf das eingelegte Etikett."
            : "Der Link ist zu lang für ein Label.",
        )
        return
      }
      setProblem(null)
      const ctx = canvas?.getContext("2d")
      if (!canvas || !ctx) return
      const { data } = result.bitmap
      const image = ctx.createImageData(widthPx, heightPx)
      const bytesPerRow = widthPx / 8
      for (let y = 0; y < heightPx; y++) {
        for (let x = 0; x < widthPx; x++) {
          const white = (data[y * bytesPerRow + (x >> 3)] >> (7 - (x & 7))) & 1
          const i = (y * widthPx + x) * 4
          const v = white ? 255 : 0
          image.data[i] = v
          image.data[i + 1] = v
          image.data[i + 2] = v
          image.data[i + 3] = 255
        }
      }
      ctx.putImageData(image, 0, 0)
    })
    return () => {
      cancelled = true
    }
  }, [link, id, name, widthPx, heightPx])

  // Shown at 2× with hard pixel edges, as tall labels at most 320 px high
  const scale = Math.min(2, 320 / heightPx)
  // The canvas stays mounted while a problem is shown: the next label that
  // fits is drawn into it as soon as it's rendered
  return (
    <div className="flex justify-center">
      {problem && <p className="text-sm text-destructive">{problem}</p>}
      <canvas
        ref={canvasRef}
        hidden={problem !== null}
        width={widthPx}
        height={heightPx}
        role="img"
        aria-label={`Vorschau des Labels für ${name}`}
        className="border rounded-sm bg-white"
        style={{
          width: widthPx * scale,
          height: "auto",
          maxWidth: "100%",
          imageRendering: "pixelated",
        }}
      />
    </div>
  )
}
