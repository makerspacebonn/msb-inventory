import { Button } from "@components/ui/button"
import { Download } from "lucide-react"
import { QRCodeCanvas } from "qrcode.react"
import { useCallback, useEffect, useRef, useState } from "react"
import type { LabelContent } from "@/src/lib/labelContent"

/**
 * The QR code of an item or a location, to look at and download as PNG.
 * Printing a label is its own action (UX-060), see PrintLabelDialog
 */
export function QrCode({
  url,
  name,
  caption,
  fileName,
  heading = true,
}: Omit<LabelContent, "printedId"> & {
  /** False in a dialog that has the title already */
  heading?: boolean
}) {
  const qrRef = useRef<HTMLCanvasElement>(null)
  const outputCanvasRef = useRef<HTMLCanvasElement>(null)
  const [pngUrl, setPngUrl] = useState<string | null>(null)

  const generatePng = useCallback(() => {
    const qrCanvas = qrRef.current
    const outputCanvas = outputCanvasRef.current
    if (!qrCanvas || !outputCanvas) return

    const ctx = outputCanvas.getContext("2d")
    if (!ctx) return

    const qrSize = 800
    const padding = 80
    const textPadding = 60
    const nameHeight = 96
    const idHeight = 72
    const totalHeight =
      qrSize + padding * 2 + textPadding + nameHeight + idHeight
    const totalWidth = qrSize + padding * 2

    outputCanvas.width = totalWidth
    outputCanvas.height = totalHeight

    // White background
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(0, 0, totalWidth, totalHeight)

    // Draw QR code
    ctx.drawImage(qrCanvas, padding, padding, qrSize, qrSize)

    // Draw item name
    ctx.fillStyle = "#000000"
    ctx.font = "bold 64px sans-serif"
    ctx.textAlign = "center"
    const nameY = padding + qrSize + textPadding + 64

    // Truncate name if too long
    let displayName = name
    const maxWidth = totalWidth - padding * 2
    while (
      ctx.measureText(displayName).width > maxWidth &&
      displayName.length > 3
    ) {
      displayName = `${displayName.slice(0, -4)}...`
    }
    ctx.fillText(displayName, totalWidth / 2, nameY)

    // Draw caption (e.g. the ID)
    ctx.font = "56px sans-serif"
    ctx.fillStyle = "#666666"
    const idY = nameY + idHeight
    ctx.fillText(caption, totalWidth / 2, idY)

    // Generate PNG URL
    const dataUrl = outputCanvas.toDataURL("image/png")
    setPngUrl(dataUrl)
  }, [name, caption])

  useEffect(() => {
    // Wait for QR code to render
    const timer = setTimeout(generatePng, 100)
    return () => clearTimeout(timer)
  }, [generatePng])

  const handleDownload = () => {
    if (!pngUrl) return
    const link = document.createElement("a")
    link.download = `${fileName}.png`
    link.href = pngUrl
    link.click()
  }

  return (
    <div className="mt-8 p-4 border rounded-lg flex flex-col items-center gap-4">
      {heading && <h3 className="text-lg font-semibold">QR-Code</h3>}

      {/* Hidden QR canvas for source */}
      <div className="hidden">
        <QRCodeCanvas ref={qrRef} value={url} size={800} level="M" />
      </div>

      {/* Hidden output canvas */}
      <canvas ref={outputCanvasRef} className="hidden" />

      {/* Display the generated PNG */}
      {pngUrl && (
        <img
          src={pngUrl}
          alt={`QR-Code für ${name}`}
          className="rounded border max-w-[160px]"
        />
      )}

      <div className="flex flex-wrap justify-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={handleDownload}
          disabled={!pngUrl}
        >
          <Download className="w-4 h-4 mr-2" />
          PNG herunterladen
        </Button>
      </div>
    </div>
  )
}
