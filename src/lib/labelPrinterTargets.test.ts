import { describe, expect, it } from "vitest"
import {
  canPrint,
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
    expect(parsed.printers?.p21.label?.widthMm).toBe(14)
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
    expect(option.printerId).toBeUndefined()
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
    expect(option.online).toBe(online)
  })

  it("marks a device that never reported as offline", () => {
    const [option] = listPrinterOptions([aDevice("horst", null)], NOW)
    expect(option).toMatchObject({ online: false, connected: null })
  })
})

describe("canPrint", () => {
  it.each([
    ["online and connected", 1_000, true, true],
    ["online, connection unknown", 1_000, undefined, true],
    ["online but not connected", 1_000, false, false],
    ["offline", 10 ** 9, true, false],
  ])("%s: %s", (_, age, connected, expected) => {
    const [option] = listPrinterOptions(
      [aDevice("horst", aStatus({ printers: { p21: { connected } } }), age)],
      NOW,
    )
    expect(canPrint(option)).toBe(expected)
  })
})

describe("pickDefaultPrinter", () => {
  const options = listPrinterOptions(
    [aDevice("anna"), aDevice("berta"), aDevice("carl", aStatus(), 10 ** 9)],
    NOW,
  )

  it.each([
    ["the last used printer", "berta", "berta"],
    ["the first online printer without history", null, "anna"],
    ["the first online printer if the last used is offline", "carl", "anna"],
    ["the first online printer if the last used is gone", "dora", "anna"],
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
              p21: { connected: true },
              pm270: { connected: false },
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

  it("picks nothing when no printer is online", () => {
    expect(pickDefaultPrinter([options[2]], null)).toBeNull()
  })
})
