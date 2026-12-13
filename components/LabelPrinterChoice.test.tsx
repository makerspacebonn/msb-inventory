// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import type { PrinterOption } from "@/src/lib/labelPrinterTargets"
import { LowBatteryWarning } from "./LabelPrinterChoice"

const aPrinter = (overrides: Partial<PrinterOption> = {}): PrinterOption => ({
  key: "labelprinter/p21",
  device: "labelprinter",
  printerId: "p21",
  name: "P21",
  model: "P21",
  online: true,
  connected: true,
  battery: 80,
  label: { widthMm: 14, heightMm: 30, widthPx: 96, heightPx: 240 },
  ...overrides,
})

// PRINT-005
describe("LowBatteryWarning", () => {
  afterEach(cleanup)

  it("warns when the chosen printer's battery is low", () => {
    render(<LowBatteryWarning printer={aPrinter({ battery: 25 })} />)
    expect(screen.getByRole("status").textContent).toContain(
      "Der Akku des Druckers ist fast leer (25 %)",
    )
  })

  it.each([
    ["a full battery", aPrinter({ battery: 30 })],
    ["an unknown battery", aPrinter({ battery: null })],
    ["no printer chosen", null],
  ])("says nothing for %s", (_, printer) => {
    render(<LowBatteryWarning printer={printer} />)
    expect(screen.queryByRole("status")).toBeNull()
  })
})
