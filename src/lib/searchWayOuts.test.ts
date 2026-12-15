import { describe, expect, it } from "vitest"
import { activeFilters, wayOuts } from "./searchWayOuts"

describe("activeFilters", () => {
  it("names each filter with the search without it", () => {
    expect(activeFilters('ist:vermisst tag:"E-Bike" cat:"Akku" lader')).toEqual(
      [
        {
          label: "Vermisst",
          wayOut: "Ohne Filter „Vermisst“",
          queryWithout: 'cat:"Akku" tag:"E-Bike" lader',
        },
        {
          label: "Kategorie „Akku“",
          wayOut: "Ohne Kategorie „Akku“",
          queryWithout: 'ist:vermisst tag:"E-Bike" lader',
        },
        {
          label: "Schlagwort „E-Bike“",
          wayOut: "Ohne Schlagwort „E-Bike“",
          queryWithout: 'ist:vermisst cat:"Akku" lader',
        },
      ],
    )
  })

  it("is empty for a plain search", () => {
    expect(activeFilters("lader")).toEqual([])
  })
})

describe("wayOuts", () => {
  it("drops one filter at a time, then offers the text alone", () => {
    expect(wayOuts('tag:"E-Bike" tag:"36V" lader')).toEqual([
      { label: "Ohne Schlagwort „E-Bike“", query: 'tag:"36V" lader' },
      { label: "Ohne Schlagwort „36V“", query: 'tag:"E-Bike" lader' },
      { label: "Nur nach „lader“ suchen", query: "lader" },
    ])
  })

  it("doesn't repeat the text alone when one filter is all there is", () => {
    expect(wayOuts("ohne:ort lader")).toEqual([
      { label: "Ohne Filter „Ohne Ort“", query: "lader" },
    ])
  })

  it("offers nothing for a plain search, or for a lone filter", () => {
    expect(wayOuts("xyz")).toEqual([])
    expect(wayOuts("ist:leer")).toEqual([])
  })
})
