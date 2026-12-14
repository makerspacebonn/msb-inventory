import { describe, expect, it } from "vitest"
import { readPrinterMessage } from "./printerMessages"

const status = { printer: "connected", wifi: -60, heap: 1000, uptime: 5 }
const read = (topic: string, payload: unknown) =>
  readPrinterMessage(topic, JSON.stringify(payload))

describe("readPrinterMessage", () => {
  it("reads a device's status", () => {
    expect(read("esp1/status", status)).toEqual({
      device: "esp1",
      message: { kind: "status", status },
    })
  })

  it.each([
    ["printer_connected", "p1", "p1"],
    ["printer_disconnected", undefined, undefined],
    ["printer_connected", "not/valid", undefined],
  ])("reads the event %s about printer %j", (event, printer, printerId) => {
    expect(read("esp1/status", { event, printer })?.message).toEqual({
      kind: "connection",
      event,
      printerId,
    })
  })

  it("reads a print result, dropping fields of the wrong type", () => {
    expect(
      read("esp1/result", {
        success: false,
        printId: 3,
        error: "Kein Papier",
        printer: "p1",
      })?.message,
    ).toEqual({
      kind: "result",
      success: false,
      printId: undefined,
      error: "Kein Papier",
      printerId: "p1",
    })
  })

  it.each([
    ["another device's status", "lamp/status", { power: "on" }],
    ["an unknown event", "esp1/status", { event: "rebooted" }],
    ["a result without success", "esp1/result", { printId: "x" }],
    ["a list", "esp1/result", [true]],
    ["another topic", "esp1/log", status],
    ["a topic without kind", "esp1", status],
  ])("ignores %s", (_, topic, payload) => {
    expect(read(topic, payload)).toBeNull()
  })

  it("ignores what isn't JSON", () => {
    expect(readPrinterMessage("esp1/status", "{oops")).toBeNull()
  })
})
