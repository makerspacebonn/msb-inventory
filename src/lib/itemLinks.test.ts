import { describe, expect, it } from "vitest"
import {
  completeWebAddress,
  isWebAddress,
  linkHost,
  linkKind,
  linkLabel,
  linkSubtitle,
} from "./itemLinks"

const link = (name: string, url = "https://example.com", type = "") => ({
  name,
  url,
  type,
})

describe("linkKind", () => {
  it("keeps the kind a link was saved with", () => {
    expect(linkKind(link("Wiki", "https://x.de", "shop"))).toBe("shop")
  })

  it.each([
    ["Bedienungsanleitung", "manual"],
    ["Anleitung/Wiki", "manual"],
    ["Herstellerwebsite", "product"],
    ["Herstellerseite", "product"],
    ["Datenblatt (PDF)", "datasheet"],
    ["Bei Amazon kaufen", "shop"],
    ["Irgendwas", "other"],
    ["", "other"],
  ] as const)("guesses %s as %s for older links", (name, kind) => {
    expect(linkKind(link(name))).toBe(kind)
  })

  it("knows video sites by their address", () => {
    expect(
      linkKind(link("So geht's", "https://www.youtube.com/watch?v=1")),
    ).toBe("video")
    expect(linkKind(link("", "https://youtu.be/abc"))).toBe("video")
  })
})

describe("linkHost", () => {
  it.each([
    ["https://www.makita.de/produkt/1", "makita.de"],
    ["http://wiki.bambulab.com/en", "wiki.bambulab.com"],
    ["javascript:alert(1)", null],
    ["kein link", null],
  ])("%s leads to %s", (url, host) => {
    expect(linkHost(url)).toBe(host)
  })
})

describe("linkLabel", () => {
  it("shows the link's own name", () => {
    expect(linkLabel(link("  Handbuch DE "))).toBe("Handbuch DE")
  })

  it("names an unnamed link by its kind", () => {
    expect(linkLabel(link("", "https://x.de", "datasheet"))).toBe("Datenblatt")
  })
})

describe("linkSubtitle", () => {
  it("says the kind and the site of a named link", () => {
    expect(
      linkSubtitle(link("Handbuch", "https://www.makita.de/x", "manual")),
    ).toBe("Anleitung · makita.de")
  })

  it("says only the site when the name is the kind already", () => {
    expect(linkSubtitle(link("", "https://makita.de", "manual"))).toBe(
      "makita.de",
    )
  })
})

describe("completeWebAddress", () => {
  it.each([
    ["makita.de/x", "https://makita.de/x"],
    [" https://makita.de ", "https://makita.de"],
    ["http://x.de", "http://x.de"],
    ["", ""],
    ["mailto:a@b.de", "mailto:a@b.de"],
  ])("%j becomes %j", (typed, url) => {
    expect(completeWebAddress(typed)).toBe(url)
  })
})

describe("isWebAddress", () => {
  it.each([
    ["https://makita.de/x", true],
    ["http://localhost", false],
    ["mailto:a@b.de", false],
    ["https://", false],
  ])("%s: %s", (url, ok) => {
    expect(isWebAddress(url)).toBe(ok)
  })
})
