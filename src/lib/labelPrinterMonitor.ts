// Server-only: keeps one long-lived MQTT subscription and caches the latest
// state of every label printer. The ESP firmware publishes status every 30s
// without the retain flag or a last-will, so state can't be fetched on demand
// and "offline" can only be derived from the age of the last status message.
// Protocol: LabelPrinter-esp/MQTT_PROTOCOL.md
import mqtt, { type MqttClient } from "mqtt"
import {
  type PrinterStatus,
  parsePrinterId,
  printerStatusSchema,
} from "@/src/lib/labelPrinterTargets"
import { LabelPrinterMemoryRepository } from "@/src/repositories/LabelPrinterMemoryRepository"
import { withKept } from "./labelPrinterMemory"
import { log } from "./log"
import { serverConfig } from "./serverConfig"

export type { PrinterStatus }

export type PrinterEvent = {
  event: "printer_connected" | "printer_disconnected"
  /** The printer the event is about; absent from older firmware */
  printerId?: string
  receivedAt: number
}

export type PrintResult = {
  printId?: string
  /** The printer the job went to; absent from older firmware */
  printerId?: string
  success: boolean
  error?: string
  receivedAt: number
}

export type LabelPrinterState = {
  device: string
  status: PrinterStatus | null
  statusReceivedAt: number | null
  /** The latest connection event of each printer, newest first */
  lastEvents: PrinterEvent[]
  recentResults: PrintResult[]
}

export type LabelPrinterSnapshot = {
  configured: boolean
  brokerConnected: boolean
  brokerError: string | null
  /** When the broker was last connected, also before a restart (PRINT-004) */
  brokerLastConnectedAt: number | null
  /** When the error was reported; it may be from before a restart */
  brokerErrorAt: number | null
  monitorStartedAt: number | null
  serverTime: number
  devices: LabelPrinterState[]
}

const MAX_RESULTS = 10

type MonitorState = {
  client: MqttClient | null
  brokerConnected: boolean
  brokerError: string | null
  brokerErrorAt: number | null
  brokerLastConnectedAt: number | null
  startedAt: number | null
  devices: Map<string, LabelPrinterState>
  /** Reading back what was kept before the restart (PRINT-004) */
  loadingKept: Promise<void> | null
}

// Stored on globalThis so dev hot reloads don't open a second connection
const globalForMonitor = globalThis as typeof globalThis & {
  __labelPrinterMonitor?: MonitorState
}

function getState(): MonitorState {
  globalForMonitor.__labelPrinterMonitor ??= {
    client: null,
    brokerConnected: false,
    brokerError: null,
    brokerErrorAt: null,
    brokerLastConnectedAt: null,
    startedAt: null,
    devices: new Map(),
    loadingKept: null,
  }
  return globalForMonitor.__labelPrinterMonitor
}

function getDevice(state: MonitorState, device: string): LabelPrinterState {
  let entry = state.devices.get(device)
  if (!entry) {
    entry = {
      device,
      status: null,
      statusReceivedAt: null,
      lastEvents: [],
      recentResults: [],
    }
    state.devices.set(device, entry)
  }
  return entry
}

function isConnectionEvent(msg: Record<string, unknown>): boolean {
  return (
    msg.event === "printer_connected" || msg.event === "printer_disconnected"
  )
}

function handleMessage(state: MonitorState, topic: string, payload: Buffer) {
  // Topics are "{deviceName}/status" and "{deviceName}/result"
  const [device, kind] = topic.split("/")
  if (!device || !kind) return

  let msg: Record<string, unknown>
  try {
    msg = JSON.parse(payload.toString())
  } catch {
    return
  }
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return

  const now = Date.now()

  // The "+/status" wildcard can match unrelated devices on the broker, so
  // only accept payloads that have the label printer's shape
  if (kind === "status") {
    const status = printerStatusSchema.safeParse(msg)
    if (status.success) {
      const entry = getDevice(state, device)
      entry.status = status.data
      entry.statusReceivedAt = now
      keep(entry)
    } else if (isConnectionEvent(msg)) {
      const entry = getDevice(state, device)
      const printerId = parsePrinterId(msg.printer)
      entry.lastEvents = [
        {
          event: msg.event as PrinterEvent["event"],
          printerId,
          receivedAt: now,
        },
        ...entry.lastEvents.filter((e) => e.printerId !== printerId),
      ]
      keep(entry)
    }
  } else if (kind === "result" && typeof msg.success === "boolean") {
    // Only track results of devices already identified via status
    const entry = state.devices.get(device)
    if (!entry) return
    entry.recentResults = [
      {
        printId: typeof msg.printId === "string" ? msg.printId : undefined,
        printerId: parsePrinterId(msg.printer),
        success: msg.success,
        error: typeof msg.error === "string" ? msg.error : undefined,
        receivedAt: now,
      },
      ...entry.recentResults,
    ].slice(0, MAX_RESULTS)
    keep(entry)
  }
}

const memory = () => new LabelPrinterMemoryRepository()

/** Stores a device's state; a failed write only costs the state after a restart */
function keep(entry: LabelPrinterState) {
  memory()
    .saveDevice(entry)
    .catch((error) =>
      log.warn("Label printer state not kept", { device: entry.device, error }),
    )
}

function keepBroker(state: MonitorState) {
  memory()
    .saveBroker({
      lastConnectedAt: state.brokerLastConnectedAt,
      lastError: state.brokerError,
      lastErrorAt: state.brokerErrorAt,
    })
    .catch((error) => log.warn("Broker state not kept", { error }))
}

/** Reads back what was kept; what arrived since then wins (PRINT-004) */
async function loadKept(state: MonitorState) {
  try {
    const kept = await memory().load()
    for (const device of kept.devices) {
      state.devices.set(
        device.device,
        withKept(getDevice(state, device.device), device, MAX_RESULTS),
      )
    }
    state.brokerLastConnectedAt ??= kept.broker.lastConnectedAt
    if (state.brokerError === null) {
      state.brokerError = kept.broker.lastError
      state.brokerErrorAt = kept.broker.lastErrorAt
    }
  } catch (error) {
    log.warn("Kept label printer state not read", { error })
  }
}

function ensureStarted(state: MonitorState) {
  const broker = serverConfig().mqtt
  if (state.client || !broker) return

  state.startedAt = Date.now()
  state.loadingKept = loadKept(state)
  const client = mqtt.connect(broker.url, {
    username: broker.username,
    password: broker.password,
    connectTimeout: 10000,
    reconnectPeriod: 5000,
    rejectUnauthorized: true,
  })
  state.client = client

  client.on("connect", () => {
    state.brokerConnected = true
    state.brokerError = null
    state.brokerErrorAt = null
    state.brokerLastConnectedAt = Date.now()
    keepBroker(state)
    client.subscribe(["+/status", "+/result"], { qos: 0 }, (err) => {
      if (err) {
        state.brokerError = `Subscribe fehlgeschlagen: ${err.message}`
        state.brokerErrorAt = Date.now()
      }
    })
  })
  client.on("message", (topic, payload) => handleMessage(state, topic, payload))
  client.on("close", () => {
    if (state.brokerConnected) state.brokerLastConnectedAt = Date.now()
    state.brokerConnected = false
    keepBroker(state)
  })
  client.on("error", (err) => {
    state.brokerError = err.message
    state.brokerErrorAt = Date.now()
    keepBroker(state)
  })
}

export async function getLabelPrinterSnapshot(): Promise<LabelPrinterSnapshot> {
  const state = getState()
  ensureStarted(state)
  await state.loadingKept

  return {
    configured: serverConfig().mqtt !== null,
    brokerConnected: state.brokerConnected,
    brokerError: state.brokerError,
    brokerErrorAt: state.brokerErrorAt,
    brokerLastConnectedAt: state.brokerLastConnectedAt,
    monitorStartedAt: state.startedAt,
    serverTime: Date.now(),
    devices: [...state.devices.values()]
      .sort((a, b) => a.device.localeCompare(b.device))
      .map((d) => ({
        ...d,
        lastEvents: [...d.lastEvents],
        recentResults: [...d.recentResults],
      })),
  }
}
