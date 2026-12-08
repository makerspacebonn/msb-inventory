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
import { Download, Printer } from "lucide-react"
import { QRCodeCanvas } from "qrcode.react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { LabelPreview } from "@/components/LabelPreview"
import {
  LabelPrinterChoice,
  rememberPrinter,
} from "@/components/LabelPrinterChoice"
import { printLabelFn } from "@/src/actions/printActions"
import { useAuth } from "@/src/context/AuthContext"
import {
  labelPixelSize,
  type PrinterOption,
} from "@/src/lib/labelPrinterTargets"
import { showError } from "@/src/lib/showError"

type QRCodeLabelProps = {
  /** The link the QR code opens */
  url: string
  name: string
  /** Line under the QR code on the downloaded PNG, e.g. "ID: 12" */
  caption: string
  /** Line the label printer prints under the QR code, e.g. "12" */
  printedId: string
  /** File name of the downloaded PNG, without extension */
  fileName: string
}

// QR code label for an item or a location: preview, PNG download and,
// for logged-in users, printing on the label printer
export function QRCodeLabel({
  url,
  name,
  caption,
  printedId,
  fileName,
}: QRCodeLabelProps) {
  const { isLoggedIn } = useAuth()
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

  const [isPrinting, setIsPrinting] = useState(false)
  const [printer, setPrinter] = useState<PrinterOption | null>(null)
  const labelSize = printer ? labelPixelSize(printer) : null

  const handlePrint = async () => {
    if (!printer) return
    setIsPrinting(true)
    try {
      const result = await printLabelFn({
        data: {
          link: url,
          name,
          id: printedId,
          target: { device: printer.device, printerId: printer.printerId },
        },
      })

      if (result.success) {
        rememberPrinter(printer)
        toast.success("Label gedruckt")
      } else {
        toast.error(result.error || "Fehler beim Drucken")
      }
    } catch (error) {
      showError(error, "Fehler beim Drucken")
    } finally {
      setIsPrinting(false)
    }
  }

  return (
    <div className="mt-8 p-4 border rounded-lg flex flex-col items-center gap-4">
      <h3 className="text-lg font-semibold">QR-Code</h3>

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

        {isLoggedIn && (
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" disabled={isPrinting}>
                <Printer className="w-4 h-4 mr-2" />
                {isPrinting ? "Drucke..." : "Label drucken"}
              </Button>
            </DialogTrigger>
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>Label drucken?</DialogTitle>
                <DialogDescription>
                  Ein QR-Code Label für "{name}" ({caption}) wird an den
                  Labeldrucker gesendet.
                </DialogDescription>
              </DialogHeader>
              <LabelPrinterChoice selected={printer} onSelect={setPrinter} />
              {labelSize && (
                <LabelPreview
                  content={{ link: url, id: printedId, name }}
                  widthPx={labelSize.widthPx}
                  heightPx={labelSize.heightPx}
                />
              )}
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Abbrechen</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button onClick={handlePrint} disabled={!printer}>
                    Drucken
                  </Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  )
}
