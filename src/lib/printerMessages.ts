// What a label printer device says over MQTT, checked before it is used
// (ARCH-018). Topics are "{device}/status" and "{device}/result"; protocol:
// LabelPrinter-esp/MQTT_PROTOCOL.md
import z from "zod/v4"
import {
  type PrinterStatus,
  parsePrinterId,
  printerStatusSchema,
} from "./labelPrinterTargets"

export type PrinterMessage =
  | { kind: "status"; status: PrinterStatus }
  | {
      kind: "connection"
      event: "printer_connected" | "printer_disconnected"
      /** Absent from older firmware */
      printerId?: string
    }
  | {
      kind: "result"
      printId?: string
      /** The printer the job went to; absent from older firmware */
      printerId?: string
      success: boolean
      error?: string
    }

const connectionSchema = z.object({
  event: z.enum(["printer_connected", "printer_disconnected"]),
  printer: z.unknown().optional(),
})

const resultSchema = z.object({
  success: z.boolean(),
  printId: z.string().optional().catch(undefined),
  error: z.string().optional().catch(undefined),
  printer: z.unknown().optional(),
})

/** A device's message, or null when it isn't one of a label printer */
export function readPrinterMessage(
  topic: string,
  payload: string,
): { device: string; message: PrinterMessage } | null {
  const [device, kind] = topic.split("/")
  if (!device || !kind) return null
  const json = parseJson(payload)
  const message =
    kind === "status"
      ? statusMessage(json)
      : kind === "result"
        ? resultMessage(json)
        : null
  return message && { device, message }
}

function parseJson(payload: string): unknown {
  try {
    return JSON.parse(payload)
  } catch {
    return null
  }
}

// The "+/status" wildcard can match unrelated devices on the broker, so only
// payloads with the label printer's shape count
function statusMessage(json: unknown): PrinterMessage | null {
  const status = printerStatusSchema.safeParse(json)
  if (status.success) return { kind: "status", status: status.data }
  const connection = connectionSchema.safeParse(json)
  if (!connection.success) return null
  return {
    kind: "connection",
    event: connection.data.event,
    printerId: parsePrinterId(connection.data.printer),
  }
}

function resultMessage(json: unknown): PrinterMessage | null {
  const result = resultSchema.safeParse(json)
  if (!result.success) return null
  const { success, printId, error, printer } = result.data
  return {
    kind: "result",
    printId,
    printerId: parsePrinterId(printer),
    success,
    error,
  }
}
