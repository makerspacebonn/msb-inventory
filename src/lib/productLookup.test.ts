import { describe, expect, it } from "vitest"
import { type Fetch, lookupProduct } from "./productLookup"

const answering =
  (status: number, body: unknown): Fetch =>
  async () =>
    new Response(JSON.stringify(body), { status })

// Shortened from a real answer (2026-12-14)
const arduino = {
  code: "OK",
  total: 1,
  offset: 0,
  items: [
    {
      ean: "7630049200050",
      title: "Arduino UNO REV3 [A000066] (B008GRTSV6)",
      description: "",
      brand: "Arduino",
      model: "7630049200050",
      category: "Toys & Games",
      offers: [
        { title: "A000066 - ARDUINO UNO REV3 MICROCONTROLLER ATMEGA328P" },
        { title: "A000066 - ARDUINO UNO REV3 MICROCONTROLLER ATMEGA328P" },
      ],
    },
  ],
}

// UX-050
describe("lookupProduct", () => {
  it("reads a known product", async () => {
    const result = await lookupProduct("7630049200050", {
      fetch: answering(200, arduino),
    })
    expect(result).toEqual({
      kind: "found",
      product: {
        ean: "7630049200050",
        title: "Arduino UNO REV3 [A000066] (B008GRTSV6)",
        brand: "Arduino",
        model: null, // was the EAN again
        description: null,
        category: "Toys & Games",
        offerTitles: ["A000066 - ARDUINO UNO REV3 MICROCONTROLLER ATMEGA328P"],
      },
    })
  })

  it("asks with the barcode", async () => {
    let asked = ""
    await lookupProduct("7630049200050", {
      url: "http://fake/lookup",
      fetch: async (url) => {
        asked = String(url)
        return new Response(JSON.stringify(arduino))
      },
    })
    expect(asked).toBe("http://fake/lookup?upc=7630049200050")
  })

  it.each([
    ["no items", answering(200, { code: "OK", total: 0, items: [] })],
    ["a code it doesn't take", answering(400, { code: "INVALID_UPC" })],
    [
      "an item without title or brand",
      answering(200, { code: "OK", items: [{ title: "" }] }),
    ],
  ])("says unknown for %s", async (_, fetch) => {
    expect(await lookupProduct("7630049200050", { fetch })).toEqual({
      kind: "unknown",
    })
  })

  it("says busy when the lookups are used up", async () => {
    const fetch = answering(429, { code: "TOO_FAST" })
    expect(await lookupProduct("7630049200050", { fetch })).toEqual({
      kind: "busy",
    })
  })

  it.each([
    ["a server error", answering(500, {})],
    ["an answer of another shape", answering(200, { items: "x" })],
    [
      "no connection",
      (async () => {
        throw new TypeError("fetch failed")
      }) as Fetch,
    ],
  ])("says failed for %s", async (_, fetch) => {
    expect(await lookupProduct("7630049200050", { fetch })).toEqual({
      kind: "failed",
    })
  })
})
