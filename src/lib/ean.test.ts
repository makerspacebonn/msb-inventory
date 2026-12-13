import { describe, expect, it } from "vitest"
import { parseEan } from "./ean"

// UX-050
describe("parseEan", () => {
  it.each([
    ["7630049200050", "7630049200050"], // Arduino Uno, EAN-13
    ["763 0049 200050", "7630049200050"],
    ["0633696492738", "0633696492738"],
    ["96385074", "96385074"], // EAN-8
    ["036000291452", "036000291452"], // UPC-A
  ])("accepts %j", (text, ean) => {
    expect(parseEan(text)).toBe(ean)
  })

  it.each([
    "7630049200051", // wrong check digit
    "763004920005", // 12 digits, wrong check digit
    "12345",
    "abc",
    "",
    "76300492000500",
  ])("refuses %j", (text) => {
    expect(parseEan(text)).toBeNull()
  })

  it("finds every wrong last digit", () => {
    for (let d = 0; d <= 9; d++) {
      const text = `763004920005${d}`
      expect(parseEan(text) !== null).toBe(d === 0)
    }
  })
})
