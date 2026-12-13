// Shared (client + server): which printers a label can be sent to, and the
// MQTT topics for a print job. A device is one ESP; it can drive several
// printers. Protocol: LabelPrinter-esp/MQTT_PROTOCOL.md
import z from "zod/v4"

// The firmware publishes status every 30s; allow 2.5 missed intervals
export const OFFLINE_AFTER_MS = 75_000

// A device name is one MQTT topic level: no "/" and no wildcards
const topicLevel = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/)

/** A printer id from a firmware message, if it is a valid one */
export function parsePrinterId(value: unknown): string | undefined {
  const parsed = topicLevel.safeParse(value)
  return parsed.success ? parsed.data : undefined
}

const labelSizeSchema = z.object({
  widthMm: z.number(),
  heightMm: z.number(),
  widthPx: z.number().optional(),
  heightPx: z.number().optional(),
  dpi: z.number().optional(),
})

const printerInfoSchema = z.object({
  name: z.string().optional(),
  model: z.string().optional(),
  connected: z.boolean().optional(),
  battery: z.number().optional(),
  label: labelSizeSchema.optional(),
})

// Periodic status. `printers` is new (one ESP, several printers); without it
// the top-level `printer`/`battery` fields describe the device's only printer
export const printerStatusSchema = z.object({
  printer: z.enum(["connected", "disconnected"]),
  battery: z.number().optional(),
  lastSeen: z.number().optional(),
  wifi: z.number(),
  heap: z.number(),
  uptime: z.number(),
  printers: z.record(topicLevel, printerInfoSchema).optional().catch(undefined),
})

export type PrinterStatus = z.infer<typeof printerStatusSchema>
export type LabelSize = z.infer<typeof labelSizeSchema>

export const printTargetSchema = z.object({
  device: topicLevel,
  // Absent: the device's only (or first) printer, via `{device}/print`
  printerId: topicLevel.optional(),
})

export type PrintTarget = z.infer<typeof printTargetSchema>

export type PrinterOption = PrintTarget & {
  /** Stable key for the UI and for remembering the last used printer */
  key: string
  device: string
  /** Display name the firmware reports for this printer */
  name: string | null
  model: string | null
  online: boolean
  connected: boolean | null
  battery: number | null
  label: LabelSize | null
}

type DeviceInput = {
  device: string
  status: PrinterStatus | null
  statusReceivedAt: number | null
}

export function isDeviceOnline(
  statusReceivedAt: number | null,
  now: number,
): boolean {
  return statusReceivedAt !== null && now - statusReceivedAt < OFFLINE_AFTER_MS
}

export function targetKey(target: PrintTarget): string {
  return target.printerId
    ? `${target.device}/${target.printerId}`
    : target.device
}

// Every printer of every device, sorted by device and printer id
export function listPrinterOptions(
  devices: DeviceInput[],
  now: number,
): PrinterOption[] {
  return devices.flatMap((d): PrinterOption[] => {
    const online = isDeviceOnline(d.statusReceivedAt, now)
    const printers = d.status?.printers
    if (printers && Object.keys(printers).length > 0) {
      return Object.entries(printers)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([printerId, p]) => ({
          key: targetKey({ device: d.device, printerId }),
          device: d.device,
          printerId,
          name: p.name ?? null,
          model: p.model ?? null,
          online,
          connected: p.connected ?? null,
          battery: p.battery ?? null,
          label: p.label ?? null,
        }))
    }
    return [
      {
        key: targetKey({ device: d.device }),
        device: d.device,
        name: null,
        model: null,
        online,
        connected: d.status ? d.status.printer === "connected" : null,
        battery: d.status?.battery ?? null,
        label: null,
      },
    ]
  })
}

export function printTopic(target: PrintTarget): string {
  return target.printerId
    ? `${target.device}/print/${target.printerId}`
    : `${target.device}/print`
}

export function resultTopic(target: PrintTarget): string {
  return `${target.device}/result`
}

// A printer takes jobs only while its device reports, the printer itself is
// connected and its label size in pixels is known. A disconnected printer
// may report a default label size, so nothing is rendered for it; until a
// printer has reported its roll the firmware leaves out `label` (agreed with
// the firmware, 2026-12-03)
export function canPrint(option: PrinterOption): boolean {
  return (
    option.online &&
    option.connected !== false &&
    labelPixelSize(option) !== null
  )
}

// Preselect the last used printer if it can print, else the first that can
export function pickDefaultPrinter(
  options: PrinterOption[],
  lastUsedKey: string | null,
): PrinterOption | null {
  const usable = options.filter(canPrint)
  return usable.find((o) => o.key === lastUsedKey) ?? usable[0] ?? null
}

// The bitmap size a printer takes, if it reports one; without it nothing can
// be printed there (the firmware only takes finished bitmaps)
export function labelPixelSize(
  printer: Pick<PrinterOption, "label">,
): { widthPx: number; heightPx: number } | null {
  const { widthPx, heightPx } = printer.label ?? {}
  return widthPx !== undefined && heightPx !== undefined
    ? { widthPx, heightPx }
    : null
}

/** Below this battery level a printer is marked to be charged (PRINT-005) */
export const LOW_BATTERY_PERCENT = 30

/** Whether a printer's battery is running low; unknown isn't low */
export function isBatteryLow(battery: number | null): boolean {
  return battery !== null && battery < LOW_BATTERY_PERCENT
}

/** How the battery reads next to a printer, e.g. "Akku 25 %, fast leer" */
export function batteryNote(battery: number | null): string | null {
  if (battery === null) return null
  return isBatteryLow(battery)
    ? `Akku ${battery} %, fast leer`
    : `Akku ${battery} %`
}
