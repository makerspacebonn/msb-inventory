// Builds the MQTT print job for a printer: a finished bitmap in the label
// size the printer reports (contract: LabelPrinter-esp MQTT_PROTOCOL.md)
import {
  labelPixelSize,
  type PrinterOption,
} from "@/src/lib/labelPrinterTargets"
import { type LabelContent, renderLabel } from "./labelBitmap"

// The firmware's MQTT buffer is 16 KB (2026-12-03); a full 384 × 240 label
// is about 15.4 KB as a job
export const MAX_JOB_BYTES = 16 * 1024

export type PrintJob =
  | { ok: true; payload: string }
  | {
      ok: false
      reason:
        | "unknown_size"
        | "unsupported_size"
        | "link_too_long"
        | "too_large"
    }

export function buildPrintJob(
  printer: Pick<PrinterOption, "label">,
  content: LabelContent,
  printId: string,
): PrintJob {
  const size = labelPixelSize(printer)
  if (!size) return { ok: false, reason: "unknown_size" }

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
    : { ok: true, payload }
}
