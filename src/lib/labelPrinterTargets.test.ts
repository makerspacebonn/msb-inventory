import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import {
  batteryNote,
  canPrint,
  isBatteryLow,
  listPrinterOptions,
  OFFLINE_AFTER_MS,
  type PrinterStatus,
  pickDefaultPrinter,
  printerStatusSchema,
  printTargetSchema,
  printTopic,
  resultTopic,
} from "./labelPrinterTargets"

const NOW = 1_000_000

function aStatus(overrides: Partial<PrinterStatus> = {}): PrinterStatus {
  return {
    printer: "connected",
    wifi: -60,
    heap: 100_000,
    uptime: 60,
    ...overrides,
  }
}

function aDevice(
  device: string,
  status: PrinterStatus | null = aStatus(),
  ageMs = 1_000,
) {
  return { device, status, statusReceivedAt: status ? NOW - ageMs : null }
}

const p21Label = {
  widthMm: 14,
  heightMm: 30,
  widthPx: 96,
  heightPx: 240,
  dpi: 203,
}

describe("printerStatusSchema", () => {
  it("accepts today's firmware status without a printers map", () => {
    const parsed = printerStatusSchema.parse({
      printer: "connected",
      battery: 50,
      wifi: -67,
      heap: 123456,
      uptime: 3600,
    })
    expect(parsed.printers).toBeUndefined()
  })

  it("reads the printers map with each printer's label size", () => {
    const parsed = printerStatusSchema.parse({
      ...aStatus(),
      printers: {
        p21: { model: "P21", connected: true, battery: 50, label: p21Label },
      },
    })
    expect(parsed.printers?.p21?.label?.widthMm).toBe(14)
  })

  it("keeps the status when the printers map is malformed", () => {
    const parsed = printerStatusSchema.parse({
      ...aStatus(),
      printers: { "bad/id": { model: "P21" } },
    })
    expect(parsed.printers).toBeUndefined()
  })

  it.each([
    ["no printer state", { wifi: -60, heap: 1, uptime: 1 }],
    ["an unrelated device", { temperature: 21 }],
  ])("rejects %s", (_, msg) => {
    expect(printerStatusSchema.safeParse(msg).success).toBe(false)
  })
})

describe("printTargetSchema", () => {
  it.each([
    ["labelprinter_horst", true],
    ["label-printer-2", true],
    ["a/b", false],
    ["+", false],
    ["#", false],
    ["", false],
  ])("device %j is valid: %s", (device, valid) => {
    expect(printTargetSchema.safeParse({ device }).success).toBe(valid)
  })
})

describe("topics", () => {
  it.each([
    [{ device: "horst" }, "horst/print"],
    [{ device: "horst", printerId: "pm270" }, "horst/print/pm270"],
  ])("prints %j on %s", (target, topic) => {
    expect(printTopic(target)).toBe(topic)
    expect(resultTopic(target)).toBe("horst/result")
  })
})

describe("listPrinterOptions", () => {
  it("lists a device without a printers map as one printer", () => {
    const [option, ...rest] = listPrinterOptions(
      [aDevice("horst", aStatus({ battery: 40 }))],
      NOW,
    )
    expect(rest).toHaveLength(0)
    expect(option).toMatchObject({
      key: "horst",
      device: "horst",
      online: true,
      connected: true,
      battery: 40,
    })
    expect(defined(option, "option").printerId).toBeUndefined()
  })

  it("lists every printer of a device from its printers map", () => {
    const options = listPrinterOptions(
      [
        aDevice(
          "horst",
          aStatus({
            printers: {
              pm270: { model: "PM270", connected: false },
              p21: {
                name: "P21 Werkbank",
                model: "P21",
                connected: true,
                label: p21Label,
              },
            },
          }),
        ),
      ],
      NOW,
    )
    expect(options.map((o) => o.key)).toEqual(["horst/p21", "horst/pm270"])
    expect(options[0]).toMatchObject({
      printerId: "p21",
      name: "P21 Werkbank",
      label: p21Label,
    })
    expect(options[1]).toMatchObject({
      name: null,
      connected: false,
      label: null,
    })
  })

  it.each([
    [OFFLINE_AFTER_MS - 1, true],
    [OFFLINE_AFTER_MS, false],
  ])("a status %i ms old means online: %s", (age, online) => {
    const [option] = listPrinterOptions([aDevice("horst", aStatus(), age)], NOW)
    expect(defined(option, "option").online).toBe(online)
  })

  it("marks a device that never reported as offline", () => {
    const [option] = listPrinterOptions([aDevice("horst", null)], NOW)
    expect(option).toMatchObject({ online: false, connected: null })
  })
})

// A loaded P21 roll as the firmware reports it
const P21_ROLL = { widthMm: 14, heightMm: 40, widthPx: 96, heightPx: 320 }

describe("canPrint", () => {
  it.each([
    ["online and connected", 1_000, true, P21_ROLL, true],
    ["online, connection unknown", 1_000, undefined, P21_ROLL, true],
    ["online but not connected", 1_000, false, P21_ROLL, false],
    ["offline", 10 ** 9, true, P21_ROLL, false],
    // The firmware leaves the label out until the printer reported its roll
    ["label size unknown", 1_000, true, undefined, false],
    [
      "label size in mm only",
      1_000,
      true,
      { widthMm: 14, heightMm: 40 },
      false,
    ],
  ])("%s", (_, age, connected, label, expected) => {
    const [option] = listPrinterOptions(
      [
        aDevice(
          "horst",
          aStatus({ printers: { p21: { connected, label } } }),
          age,
        ),
      ],
      NOW,
    )
    expect(canPrint(defined(option, "option"))).toBe(expected)
  })
})

describe("pickDefaultPrinter", () => {
  // A device whose one printer is connected and has a known roll
  const ready = (device: string, ageMs?: number) =>
    aDevice(
      device,
      aStatus({ printers: { p21: { connected: true, label: P21_ROLL } } }),
      ageMs,
    )
  const options = listPrinterOptions(
    [ready("anna"), ready("berta"), ready("carl", 10 ** 9)],
    NOW,
  )

  it.each([
    ["the last used printer", "berta/p21", "berta/p21"],
    ["the first online printer without history", null, "anna/p21"],
    [
      "the first online printer if the last used is offline",
      "carl/p21",
      "anna/p21",
    ],
    ["the first online printer if the last used is gone", "dora", "anna/p21"],
  ])("picks %s", (_, lastUsed, expected) => {
    expect(pickDefaultPrinter(options, lastUsed)?.key).toBe(expected)
  })

  it("skips a printer that is not connected, even if last used", () => {
    const withDisconnected = listPrinterOptions(
      [
        aDevice(
          "horst",
          aStatus({
            printers: {
              p21: { connected: true, label: P21_ROLL },
              pm270: { connected: false, label: P21_ROLL },
            },
          }),
        ),
      ],
      NOW,
    )
    expect(pickDefaultPrinter(withDisconnected, "horst/pm270")?.key).toBe(
      "horst/p21",
    )
  })

  it("skips a printer whose label size is not known yet", () => {
    const withUnknown = listPrinterOptions(
      [
        aDevice(
          "horst",
          aStatus({
            printers: {
              p21: { connected: true },
              pm270: { connected: true, label: P21_ROLL },
            },
          }),
        ),
      ],
      NOW,
    )
    expect(pickDefaultPrinter(withUnknown, "horst/p21")?.key).toBe(
      "horst/pm270",
    )
  })

  it("picks nothing when no printer is online", () => {
    const offline = defined(options[2], "offline printer")
    expect(pickDefaultPrinter([offline], null)).toBeNull()
  })
})

// PRINT-005
describe("battery", () => {
  it.each([
    [null, false, null],
    [100, false, "Akku 100 %"],
    [30, false, "Akku 30 %"],
    [29, true, "Akku 29 %, fast leer"],
    [0, true, "Akku 0 %, fast leer"],
  ])("at %j is low: %s, reads %j", (battery, low, note) => {
    expect(isBatteryLow(battery)).toBe(low)
    expect(batteryNote(battery)).toBe(note)
  })
})
