import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import type { LabelPrinterState } from "./labelPrinterMonitor"
import type { PrinterStatus } from "./labelPrinterTargets"
import { printerOverview, resultPrinterTitle } from "./printerOverview"

const NOW = 1_000_000

const roll = {
  widthMm: 14,
  heightMm: 30,
  widthPx: 96,
  heightPx: 216,
  dpi: 203,
}

const aStatus = (overrides: Partial<PrinterStatus> = {}): PrinterStatus => ({
  printer: "connected",
  battery: 75,
  wifi: -60,
  heap: 36000,
  uptime: 3600,
  ...overrides,
})

const aDevice = (
  overrides: Partial<LabelPrinterState> = {},
): LabelPrinterState => ({
  device: "labelprinter_horst",
  status: aStatus(),
  statusReceivedAt: NOW - 5_000,
  lastEvents: [],
  recentResults: [],
  ...overrides,
})

// Shaped like the real status of 2026-12-04
const twoPrinters = aStatus({
  printers: {
    p21: {
      model: "P21",
      name: "P21 Hauptraum",
      connected: true,
      battery: 75,
      label: roll,
    },
    pm270: {
      model: "PM270",
      name: "PM270 Hauptraum",
      connected: false,
      battery: 75,
      label: { ...roll, widthMm: 54, widthPx: 384, heightPx: 240 },
    },
  },
})

describe("printerOverview", () => {
  it("lists each printer of the device with its name, model and id", () => {
    const [p21, pm270] = printerOverview(aDevice({ status: twoPrinters }), NOW)
    expect(p21).toMatchObject({
      title: "P21 Hauptraum",
      details: "P21 · p21",
      connected: true,
      battery: 75,
      label: roll,
      ready: true,
    })
    expect(pm270).toMatchObject({
      title: "PM270 Hauptraum",
      connected: false,
      // Not current while disconnected
      battery: null,
      label: null,
      ready: false,
    })
  })

  it.each([
    {
      case: "a printer without a name is titled by its model",
      printer: { model: "P21", connected: true, label: roll },
      title: "P21",
      details: "p21",
    },
    {
      case: "a printer without name and model is titled by its id",
      printer: { connected: true, label: roll },
      title: "p21",
      details: null,
    },
  ])("$case", ({ printer, title, details }) => {
    const [overview] = printerOverview(
      aDevice({ status: aStatus({ printers: { p21: printer } }) }),
      NOW,
    )
    expect(overview).toMatchObject({ title, details })
  })

  it.each([
    {
      case: "device offline",
      device: { statusReceivedAt: NOW - 10 * 60_000 },
      printer: { connected: true, label: roll },
      ready: false,
    },
    {
      case: "printer disconnected",
      device: {},
      printer: { connected: false, label: roll },
      ready: false,
    },
    {
      case: "roll not reported yet",
      device: {},
      printer: { connected: true },
      ready: false,
    },
    {
      case: "ready",
      device: {},
      printer: { connected: true, label: roll },
      ready: true,
    },
  ])("ready to print: $case", ({ device, printer, ready }) => {
    const [overview] = printerOverview(
      aDevice({ ...device, status: aStatus({ printers: { p21: printer } }) }),
      NOW,
    )
    expect(defined(overview, "printer").ready).toBe(ready)
  })

  it("takes each printer's own last connection event", () => {
    const [p21, pm270] = printerOverview(
      aDevice({
        status: twoPrinters,
        lastEvents: [
          { event: "printer_disconnected", printerId: "pm270", receivedAt: 2 },
          { event: "printer_connected", printerId: "p21", receivedAt: 1 },
        ],
      }),
      NOW,
    )
    expect(defined(p21, "p21").lastChange).toEqual({
      connected: true,
      receivedAt: 1,
    })
    expect(defined(pm270, "pm270").lastChange).toEqual({
      connected: false,
      receivedAt: 2,
    })
  })

  it("shows the device as its only printer with older firmware", () => {
    const overview = printerOverview(
      aDevice({
        status: aStatus({ printer: "disconnected" }),
        lastEvents: [{ event: "printer_disconnected", receivedAt: 3 }],
      }),
      NOW,
    )
    expect(overview).toEqual([
      expect.objectContaining({
        title: "Drucker",
        connected: false,
        lastChange: { connected: false, receivedAt: 3 },
      }),
    ])
  })
})

describe("resultPrinterTitle", () => {
  it.each([
    {
      case: "several printers",
      status: twoPrinters,
      id: "pm270",
      title: "PM270 Hauptraum",
    },
    { case: "unknown id", status: twoPrinters, id: "p99", title: "p99" },
    { case: "no id", status: twoPrinters, id: undefined, title: null },
    {
      case: "only one printer",
      status: aStatus({ printers: { p21: { connected: true } } }),
      id: "p21",
      title: null,
    },
  ])("$case → $title", ({ status, id, title }) => {
    expect(resultPrinterTitle(aDevice({ status }), id)).toBe(title)
  })
})
