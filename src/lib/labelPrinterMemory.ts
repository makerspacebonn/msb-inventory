// What the server keeps of the label printers across restarts (PRINT-004):
// each device's last status, connection events and print results, and when
// the broker was last connected. Read back through these schemas, as the
// stored JSON may come from an older version
import z from "zod/v4"
import type {
  LabelPrinterState,
  PrinterEvent,
  PrintResult,
} from "./labelPrinterMonitor"
import { printerStatusSchema } from "./labelPrinterTargets"

/** The key of the broker's row; device names can't contain ":" */
export const BROKER_KEY = "broker:"

const eventSchema = z.object({
  event: z.enum(["printer_connected", "printer_disconnected"]),
  printerId: z.string().optional(),
  receivedAt: z.number(),
})

const resultSchema = z.object({
  printId: z.string().optional(),
  printerId: z.string().optional(),
  success: z.boolean(),
  error: z.string().optional(),
  receivedAt: z.number(),
})

export const keptDeviceSchema = z.object({
  status: printerStatusSchema.nullable(),
  statusReceivedAt: z.number().nullable(),
  lastEvents: z.array(eventSchema),
  recentResults: z.array(resultSchema),
})

export type KeptDevice = z.infer<typeof keptDeviceSchema>

/** The broker connection as last known */
export const keptBrokerSchema = z.object({
  lastConnectedAt: z.number().nullable(),
  lastError: z.string().nullable(),
  lastErrorAt: z.number().nullable(),
})

export type KeptBroker = z.infer<typeof keptBrokerSchema>

/** A device's state as it's kept */
export function keptDevice({
  status,
  statusReceivedAt,
  lastEvents,
  recentResults,
}: LabelPrinterState): KeptDevice {
  return { status, statusReceivedAt, lastEvents, recentResults }
}

/** A stored device row read back; null when it doesn't fit (any more) */
export function readKeptDevice(
  device: string,
  value: unknown,
): LabelPrinterState | null {
  const parsed = keptDeviceSchema.safeParse(value)
  return parsed.success ? { device, ...parsed.data } : null
}

/** The stored broker row read back; nothing known when it doesn't fit */
export function readKeptBroker(value: unknown): KeptBroker {
  const parsed = keptBrokerSchema.safeParse(value)
  return parsed.success
    ? parsed.data
    : { lastConnectedAt: null, lastError: null, lastErrorAt: null }
}

const newest = <T extends { receivedAt: number }>(a: T[], b: T[]) =>
  [...a, ...b].sort((x, y) => y.receivedAt - x.receivedAt)

/**
 * A device's state with what was kept of it before the restart: a status
 * received since wins over the kept one; events and results are joined
 */
export function withKept(
  current: LabelPrinterState,
  kept: LabelPrinterState,
  maxResults: number,
): LabelPrinterState {
  const currentIsNewer =
    current.statusReceivedAt !== null &&
    (kept.statusReceivedAt === null ||
      current.statusReceivedAt >= kept.statusReceivedAt)
  const events: PrinterEvent[] = []
  for (const event of newest(current.lastEvents, kept.lastEvents)) {
    if (!events.some((e) => e.printerId === event.printerId)) events.push(event)
  }
  const results: PrintResult[] = []
  for (const result of newest(current.recentResults, kept.recentResults)) {
    const same = results.some(
      (r) => r.receivedAt === result.receivedAt && r.printId === result.printId,
    )
    if (!same) results.push(result)
  }
  return {
    device: current.device,
    status: currentIsNewer ? current.status : kept.status,
    statusReceivedAt: currentIsNewer
      ? current.statusReceivedAt
      : kept.statusReceivedAt,
    lastEvents: events,
    recentResults: results.slice(0, maxResults),
  }
}
