import { describe, expect, it } from "vitest"
import {
  keptDevice,
  readKeptBroker,
  readKeptDevice,
  withKept,
} from "./labelPrinterMemory"
import type { LabelPrinterState } from "./labelPrinterMonitor"

const aStatus = {
  printer: "connected" as const,
  wifi: -60,
  heap: 50_000,
  uptime: 10,
}

const aDevice = (
  overrides: Partial<LabelPrinterState> = {},
): LabelPrinterState => ({
  device: "labelprinter",
  status: null,
  statusReceivedAt: null,
  lastEvents: [],
  recentResults: [],
  ...overrides,
})

// PRINT-004
describe("kept label printer state", () => {
  it("reads back what was kept", () => {
    const device = aDevice({
      status: aStatus,
      statusReceivedAt: 1000,
      lastEvents: [
        { event: "printer_connected", printerId: "p21", receivedAt: 900 },
      ],
      recentResults: [{ printId: "a", success: true, receivedAt: 950 }],
    })
    const stored = JSON.parse(JSON.stringify(keptDevice(device)))
    expect(readKeptDevice("labelprinter", stored)).toEqual(device)
  })

  it.each([null, "x", { status: "broken" }])(
    "drops a stored row that doesn't fit: %j",
    (value) => {
      expect(readKeptDevice("labelprinter", value)).toBeNull()
    },
  )

  it("knows nothing of the broker when its row is missing or broken", () => {
    const nothing = {
      lastConnectedAt: null,
      lastError: null,
      lastErrorAt: null,
    }
    expect(readKeptBroker(undefined)).toEqual(nothing)
    expect(readKeptBroker({ lastConnectedAt: "yesterday" })).toEqual(nothing)
    expect(
      readKeptBroker({ lastConnectedAt: 5, lastError: "x", lastErrorAt: 6 }),
    ).toEqual({
      lastConnectedAt: 5,
      lastError: "x",
      lastErrorAt: 6,
    })
  })

  it("shows the kept status until a new one arrives", () => {
    const kept = aDevice({ status: aStatus, statusReceivedAt: 1000 })
    expect(withKept(aDevice(), kept, 10)).toMatchObject({
      status: aStatus,
      statusReceivedAt: 1000,
    })
    const fresh = { ...aStatus, uptime: 5 }
    expect(
      withKept(aDevice({ status: fresh, statusReceivedAt: 2000 }), kept, 10),
    ).toMatchObject({ status: fresh, statusReceivedAt: 2000 })
  })

  it("keeps each printer's newest event and joins the results, newest first", () => {
    const kept = aDevice({
      lastEvents: [
        { event: "printer_connected", printerId: "p21", receivedAt: 100 },
        { event: "printer_connected", printerId: "pm270", receivedAt: 90 },
      ],
      recentResults: [
        { printId: "a", success: true, receivedAt: 100 },
        { printId: "b", success: false, receivedAt: 80 },
      ],
    })
    const current = aDevice({
      lastEvents: [
        { event: "printer_disconnected", printerId: "p21", receivedAt: 200 },
      ],
      recentResults: [
        { printId: "c", success: true, receivedAt: 200 },
        { printId: "a", success: true, receivedAt: 100 },
      ],
    })
    const joined = withKept(current, kept, 2)
    expect(joined.lastEvents.map((e) => [e.printerId, e.event])).toEqual([
      ["p21", "printer_disconnected"],
      ["pm270", "printer_connected"],
    ])
    expect(joined.recentResults.map((r) => r.printId)).toEqual(["c", "a"])
  })
})
