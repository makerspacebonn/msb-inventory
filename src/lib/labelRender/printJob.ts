// Builds the MQTT print job for a printer. Printers that report their label
// size in pixels get a finished bitmap; the others get the old job and lay
// out the label themselves (contract: LabelPrinter-esp Plans/multi-printer-ble.md)
import {
  labelPixelSize,
  type PrinterOption,
} from "@/src/lib/labelPrinterTargets"
import { type LabelContent, renderLabel } from "./labelBitmap"

// The firmware's MQTT buffer is 16 KB (2026-12-03); a full 384 × 240 label
// is about 15.4 KB as a job
export const MAX_JOB_BYTES = 16 * 1024

export type PrintJob =
  | { ok: true; kind: "bitmap" | "layout"; payload: string }
  | {
      ok: false
      reason: "unsupported_size" | "link_too_long" | "too_large"
    }

export function buildPrintJob(
  printer: Pick<PrinterOption, "label">,
  content: LabelContent,
  printId: string,
): PrintJob {
  const size = labelPixelSize(printer)
  if (!size) {
    const payload = JSON.stringify({ printId, ...content })
    return payload.length > MAX_JOB_BYTES
      ? { ok: false, reason: "too_large" }
      : { ok: true, kind: "layout", payload }
  }

  const rendered = renderLabel(content, size)
  if (!rendered.ok) return rendered
  const { bitmap } = rendered
  const payload = JSON.stringify({
    printId,
    bitmap: Buffer.from(bitmap.data).toString("base64"),
    widthPx: bitmap.widthPx,
    heightPx: bitmap.heightPx,
  })
  return payload.length > MAX_JOB_BYTES
    ? { ok: false, reason: "too_large" }
    : { ok: true, kind: "bitmap", payload }
}
