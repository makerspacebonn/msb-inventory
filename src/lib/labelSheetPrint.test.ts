import { describe, expect, it } from "vitest"
import {
  DEFAULT_SHEET_SETTINGS,
  type LabelData,
  labelDataRequest,
  labelPosition,
  offsetFor,
  offsetValue,
  pdfFileName,
  pdfLook,
  readSheetSettings,
  type SheetSettings,
  sheetCount,
  sheetLabels,
  sheetSummary,
  startLabelState,
  startOnSheet,
  templateFor,
  withOffset,
  withTemplate,
} from "./labelSheetPrint"
import type { LabelEntry } from "./labelSheetState"
import {
  findTemplate,
  LABEL_TEMPLATES,
  type LabelTemplate,
} from "./labelSheets"

const first = LABEL_TEMPLATES[0] as LabelTemplate
const other = LABEL_TEMPLATES[1] as LabelTemplate

// 3 columns × 2 rows = 6 labels per sheet
const small: LabelTemplate = { ...first, id: "small", columns: 3, rows: 2 }

function anEntry(overrides: Partial<LabelEntry> = {}): LabelEntry {
  return { kind: "item", id: 1, name: "Bohrmaschine", copies: 1, ...overrides }
}

function someData(overrides: Partial<LabelData> = {}): LabelData {
  return { baseUrl: "https://inv.test", items: [], locations: [], ...overrides }
}

function someSettings(overrides: Partial<SheetSettings> = {}): SheetSettings {
  return { ...DEFAULT_SHEET_SETTINGS, ...overrides }
}

describe("readSheetSettings", () => {
  it.each([
    ["nothing stored", null, null],
    ["an empty value", "", null],
    [
      "full settings",
      { templateId: other.id, offsetByTemplate: { a: { x: 1, y: -2 } } },
      { templateId: other.id, offsetByTemplate: { a: { x: 1, y: -2 } } },
    ],
    ["an empty object", {}, DEFAULT_SHEET_SETTINGS],
    ["a number", 5, DEFAULT_SHEET_SETTINGS],
    [
      "a template id that isn't text",
      { templateId: 7, offsetByTemplate: {} },
      DEFAULT_SHEET_SETTINGS,
    ],
    [
      "unreadable offsets, keeping the readable ones",
      { offsetByTemplate: { a: { x: "1", y: 0 }, b: null, c: { x: 0, y: 3 } } },
      { ...DEFAULT_SHEET_SETTINGS, offsetByTemplate: { c: { x: 0, y: 3 } } },
    ],
    [
      "offsets that aren't an object",
      { templateId: other.id, offsetByTemplate: [1, 2] },
      { templateId: other.id, offsetByTemplate: {} },
    ],
  ])("reads %s", (_, stored, expected) => {
    expect(readSheetSettings(stored)).toEqual(expected)
  })
})

describe("sheet settings", () => {
  it("falls back to the first template for an unknown id", () => {
    expect(templateFor(someSettings({ templateId: "gone" }))).toBe(first)
    expect(templateFor(someSettings({ templateId: other.id }))).toEqual(
      findTemplate(other.id),
    )
  })

  it("keeps a printer correction per template", () => {
    const settings = withOffset(someSettings(), other, { x: 1.5, y: -1 })
    expect(offsetFor(settings, other)).toEqual({ x: 1.5, y: -1 })
    expect(offsetFor(settings, first)).toEqual({ x: 0, y: 0 })
  })

  it("changing the template keeps the corrections", () => {
    const settings = withOffset(someSettings(), other, { x: 2, y: 0 })
    expect(withTemplate(settings, other.id)).toEqual({
      templateId: other.id,
      offsetByTemplate: { [other.id]: { x: 2, y: 0 } },
    })
  })

  it.each([
    ["", 0],
    ["abc", 0],
    ["1.5", 1.5],
    ["-2", -2],
  ])("reads the correction %j as %d", (text, value) => {
    expect(offsetValue(text)).toBe(value)
  })
})

describe("start grid", () => {
  it.each([
    [0, 0],
    [5, 5],
    [6, 5],
    [99, 5],
  ])("keeps the stored start %d on the sheet as %d", (stored, start) => {
    expect(startOnSheet(stored, small)).toBe(start)
  })

  it.each([
    [0, 2, 3, "used"],
    [1, 2, 3, "used"],
    [2, 2, 3, "printed"],
    [4, 2, 3, "printed"],
    [5, 2, 3, "free"],
    [0, 0, 0, "free"],
  ])(
    "label %d with start %d and %d labels is %s",
    (index, start, count, state) => {
      expect(startLabelState(index, start, count)).toBe(state)
    },
  )

  it.each([
    [0, 1, 1],
    [2, 1, 3],
    [3, 2, 1],
    [5, 2, 3],
  ])("label %d sits in row %d, column %d", (index, row, column) => {
    expect(labelPosition(index, small)).toEqual({ row, column })
  })
})

describe("sheetCount and sheetSummary", () => {
  it.each([
    [0, 0, 0],
    [1, 0, 1],
    [6, 0, 1],
    [7, 0, 2],
    [1, 5, 1],
    [2, 5, 2],
    [13, 0, 3],
  ])("%d labels from label %d take %d sheets", (count, start, sheets) => {
    expect(sheetCount(count, start, small)).toBe(sheets)
  })

  it.each([
    [0, 0, ""],
    [1, 1, "1 Etikett auf 1 Bogen. "],
    [2, 1, "2 Etiketten auf 1 Bogen. "],
    [8, 2, "8 Etiketten auf 2 Bögen. "],
  ])("%d labels on %d sheets read %j", (count, sheets, text) => {
    expect(sheetSummary(count, sheets)).toBe(text)
  })
})

describe("labelDataRequest", () => {
  const entries = [
    anEntry({ id: 1 }),
    anEntry({ kind: "location", id: 2 }),
    anEntry({ id: 3 }),
  ]

  it("asks for the items and locations on the list", () => {
    expect(labelDataRequest(entries, "labels")).toEqual({
      itemIds: [1, 3],
      locationIds: [2],
    })
  })

  it("asks for nothing for a test page", () => {
    expect(labelDataRequest(entries, "testPage")).toEqual({
      itemIds: [],
      locationIds: [],
    })
  })
})

describe("sheetLabels", () => {
  it("makes one label per copy, with the server's current name", () => {
    const result = sheetLabels(
      [anEntry({ id: 4, name: "Alter Name", copies: 2 })],
      someData({ items: [{ id: 4, name: "Neuer Name" }] }),
      "http://localhost:3000",
    )
    const label = {
      url: "https://inv.test/i/4",
      name: "Neuer Name",
      path: null,
    }
    expect(result).toEqual({ labels: [label, label], missing: [] })
  })

  it("gives location labels their parent path", () => {
    const { labels } = sheetLabels(
      [anEntry({ kind: "location", id: 9, name: "Kiste" })],
      someData({
        locations: [{ id: 9, name: "Kiste", path: ["Halle", "Regal"] }],
      }),
      "",
    )
    expect(labels).toEqual([
      { url: "https://inv.test/l/9", name: "Kiste", path: ["Halle", "Regal"] },
    ])
  })

  it("uses the address the app is opened under without a configured one", () => {
    const { labels } = sheetLabels(
      [anEntry({ id: 4 })],
      someData({ baseUrl: "", items: [{ id: 4, name: "Bohrmaschine" }] }),
      "http://localhost:3000",
    )
    expect(labels[0]?.url).toBe("http://localhost:3000/i/4")
  })

  it("skips entries the server doesn't know and names them, in list order", () => {
    const result = sheetLabels(
      [
        anEntry({ id: 1, name: "Weg" }),
        anEntry({ kind: "location", id: 1, name: "Auch weg" }),
        anEntry({ id: 2, name: "Da" }),
      ],
      // A location with the same id as a missing item doesn't count for it
      someData({ items: [{ id: 2, name: "Da" }], locations: [] }),
      "",
    )
    expect(result.labels.map((l) => l.name)).toEqual(["Da"])
    expect(result.missing).toEqual(["Weg", "Auch weg"])
  })

  it("keeps item and location ids apart", () => {
    const { labels, missing } = sheetLabels(
      [anEntry({ kind: "location", id: 3, name: "Regal" })],
      someData({ items: [{ id: 3, name: "Item 3" }] }),
      "",
    )
    expect(labels).toEqual([])
    expect(missing).toEqual(["Regal"])
  })

  it("prints nothing for an empty list", () => {
    expect(sheetLabels([], someData(), "")).toEqual({ labels: [], missing: [] })
  })
})

describe("PDF look and file name", () => {
  it.each([
    ["labels", false, { outlines: false, numbered: false }],
    ["labels", true, { outlines: true, numbered: false }],
    ["testPage", false, { outlines: true, numbered: true }],
    ["testPage", true, { outlines: true, numbered: true }],
  ] as const)("%s with outlines %s", (kind, outlines, look) => {
    expect(pdfLook(kind, outlines)).toEqual(look)
  })

  it("dates a label PDF and names a test page after its template", () => {
    const now = new Date("2026-12-14T23:30:00Z")
    expect(pdfFileName("labels", small, now)).toBe("etiketten-2026-12-14.pdf")
    expect(pdfFileName("testPage", small, now)).toBe("probeseite-small.pdf")
  })
})
