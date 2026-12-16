import { describe, expect, it } from "vitest"
import type { ItemLink } from "@/src/app/types"
import { reorderChange, reorderSchema, withShopLink } from "./reorderNote"

const now = new Date("2026-12-16T10:00:00Z")
const since = new Date("2026-12-01T10:00:00Z")
const shop = "https://www.reichelt.de/pla-p1.html"
const aLink = (overrides: Partial<ItemLink> = {}): ItemLink => ({
  url: "https://makita.de/anleitung.pdf",
  name: "Anleitung",
  type: "manual",
  ...overrides,
})
const fresh = {
  consumable: true,
  usedUpSince: null,
  reorderNote: null,
  links: null,
}

describe("reorderSchema", () => {
  const parse = (note: string, shopUrl: string) =>
    reorderSchema.safeParse({ itemId: 1, note, shopUrl })

  it.each([
    ["nothing said", "", "", null, null],
    ["only blanks", "  ", "  ", null, null],
    ["a note", " blaues PLA ", "", "blaues PLA", null],
    [
      "an address without https",
      "",
      "reichelt.de/x",
      null,
      "https://reichelt.de/x",
    ],
    ["a full address", "", shop, null, shop],
  ])("takes %s", (_, note, shopUrl, wantNote, wantShop) => {
    expect(parse(note, shopUrl)).toMatchObject({
      success: true,
      data: { note: wantNote, shopUrl: wantShop },
    })
  })

  it.each([
    ["a note that is too long", "x".repeat(201), ""],
    ["a shop that isn't a web address", "", "javascript:alert(1)"],
    ["a word instead of an address", "", "reichelt"],
  ])("refuses %s", (_, note, shopUrl) => {
    expect(parse(note, shopUrl).success).toBe(false)
  })
})

describe("withShopLink", () => {
  it("adds the shop as a source after the other links", () => {
    expect(withShopLink([aLink()], shop)).toEqual([
      aLink(),
      { url: shop, name: "", type: "shop" },
    ])
  })

  it("keeps the links when the shop is one of them already", () => {
    const links = [aLink({ url: shop, type: "shop" })]
    expect(withShopLink(links, shop)).toBe(links)
  })

  it("keeps the links when no shop was given", () => {
    expect(withShopLink(null, null)).toBeNull()
  })
})

describe("reorderChange", () => {
  it("reports it used up now, with nothing said", () => {
    expect(reorderChange(fresh, { note: null, shopUrl: null }, now)).toEqual({
      usedUpSince: now,
    })
  })

  it("keeps note and shop", () => {
    expect(
      reorderChange(fresh, { note: "2 Rollen", shopUrl: shop }, now),
    ).toEqual({
      usedUpSince: now,
      reorderNote: "2 Rollen",
      links: [{ url: shop, name: "", type: "shop" }],
    })
  })

  it("changes only the note of an item reported before", () => {
    const usedUp = { ...fresh, usedUpSince: since, reorderNote: "1 Rolle" }
    expect(
      reorderChange(usedUp, { note: "2 Rollen", shopUrl: null }, now),
    ).toEqual({ reorderNote: "2 Rollen" })
  })

  it("clears the note when it is emptied", () => {
    const usedUp = { ...fresh, usedUpSince: since, reorderNote: "1 Rolle" }
    expect(reorderChange(usedUp, { note: null, shopUrl: null }, now)).toEqual({
      reorderNote: null,
    })
  })

  it("changes nothing when said again", () => {
    const usedUp = {
      ...fresh,
      usedUpSince: since,
      reorderNote: "2 Rollen",
      links: [{ url: shop, name: "", type: "shop" }],
    }
    expect(
      reorderChange(usedUp, { note: "2 Rollen", shopUrl: shop }, now),
    ).toBeNull()
  })
})
