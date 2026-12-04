// What the printers page shows about each printer of a label printer device:
// one entry per printer of the status' `printers` map, or one for the whole
// device with older firmware that doesn't send it.
import type {
  LabelPrinterState,
  PrinterEvent,
} from "@/src/lib/labelPrinterMonitor"
import {
  canPrint,
  type LabelSize,
  listPrinterOptions,
  type PrinterOption,
} from "@/src/lib/labelPrinterTargets"

export type PrinterOverview = {
  key: string
  /** Display name, else model, else id */
  title: string
  /** Model and printer id, when they add something to the title */
  details: string | null
  connected: boolean | null
  // Battery and roll only while connected: a disconnected printer's values
  // aren't current (its roll may be the model's default)
  battery: number | null
  label: LabelSize | null
  /** Whether a label can be printed on it now (see canPrint) */
  ready: boolean
  /** The last time the printer connected or disconnected */
  lastChange: { connected: boolean; receivedAt: number } | null
}

export function printerTitle(
  option: Pick<PrinterOption, "name" | "model" | "printerId">,
): string {
  return option.name ?? option.model ?? option.printerId ?? "Drucker"
}

function lastChangeOf(
  events: PrinterEvent[],
  printerId: string | undefined,
): PrinterOverview["lastChange"] {
  // Older firmware sends events without a printer id, for its only printer
  const event = events.find((e) => e.printerId === printerId)
  return event
    ? {
        connected: event.event === "printer_connected",
        receivedAt: event.receivedAt,
      }
    : null
}

export function printerOverview(
  device: LabelPrinterState,
  now: number,
): PrinterOverview[] {
  return listPrinterOptions([device], now).map((option) => {
    const title = printerTitle(option)
    const details = [option.model, option.printerId]
      .filter((part): part is string => !!part && part !== title)
      .join(" · ")
    return {
      key: option.key,
      title,
      details: details || null,
      connected: option.connected,
      battery: option.connected === false ? null : option.battery,
      label: option.connected === false ? null : option.label,
      ready: canPrint(option),
      lastChange: lastChangeOf(device.lastEvents, option.printerId),
    }
  })
}

/** The name of the printer a print result belongs to, if the device has several */
export function resultPrinterTitle(
  device: LabelPrinterState,
  printerId: string | undefined,
): string | null {
  const printers = device.status?.printers
  if (!printerId || !printers || Object.keys(printers).length < 2) return null
  const printer = printers[printerId]
  return printerTitle({
    name: printer?.name ?? null,
    model: printer?.model ?? null,
    printerId,
  })
}
