import type { SheetLabel } from "./labelPdf"
import type { LabelEntry } from "./labelSheetState"
import {
  findTemplate,
  LABEL_TEMPLATES,
  type LabelTemplate,
  labelsPerSheet,
} from "./labelSheets"

// The label page's logic that needs neither the screen nor the database:
// which labels a PDF gets, the per-device sheet settings and how the start
// grid shows each label (ARCH-018).

export type Offset = { x: number; y: number }

// Per-device settings: the chosen sheet type and the printer correction for
// each sheet type (each printer feeds differently). The next free label
// belongs to the user's label sheet, so it is the same on all devices
export type SheetSettings = {
  templateId: string
  offsetByTemplate: Record<string, Offset>
}

export const DEFAULT_SHEET_SETTINGS: SheetSettings = {
  templateId: LABEL_TEMPLATES[0].id,
  offsetByTemplate: {},
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isOffset = (value: unknown): value is Offset =>
  isRecord(value) && typeof value.x === "number" && typeof value.y === "number"

/**
 * Settings as stored in the browser (already JSON-parsed). Anything missing
 * or unreadable falls back to the defaults; nothing stored gives null.
 */
export function readSheetSettings(stored: unknown): SheetSettings | null {
  if (!stored) return null
  if (!isRecord(stored)) return DEFAULT_SHEET_SETTINGS
  const offsets: Record<string, Offset> = isRecord(stored.offsetByTemplate)
    ? Object.fromEntries(
        Object.entries(stored.offsetByTemplate).flatMap(([id, offset]) =>
          isOffset(offset) ? [[id, offset] as const] : [],
        ),
      )
    : {}
  return {
    templateId:
      typeof stored.templateId === "string"
        ? stored.templateId
        : DEFAULT_SHEET_SETTINGS.templateId,
    offsetByTemplate: offsets,
  }
}

/** The chosen sheet type; an unknown one falls back to the first */
export const templateFor = (settings: SheetSettings): LabelTemplate =>
  findTemplate(settings.templateId) ?? LABEL_TEMPLATES[0]

export const offsetFor = (
  settings: SheetSettings,
  template: LabelTemplate,
): Offset => settings.offsetByTemplate[template.id] ?? { x: 0, y: 0 }

export const withTemplate = (
  settings: SheetSettings,
  templateId: string,
): SheetSettings => ({ ...settings, templateId })

export const withOffset = (
  settings: SheetSettings,
  template: LabelTemplate,
  offset: Offset,
): SheetSettings => ({
  ...settings,
  offsetByTemplate: { ...settings.offsetByTemplate, [template.id]: offset },
})

/** The stored first free label, kept on the sheet */
export const startOnSheet = (stored: number, template: LabelTemplate) =>
  Math.min(stored, labelsPerSheet(template) - 1)

/** A printer correction typed into a number field; empty or invalid is 0 */
export const offsetValue = (text: string) => Number(text) || 0

/** How many sheets the labels take, starting at the first free one */
export function sheetCount(
  labelCount: number,
  start: number,
  template: LabelTemplate,
): number {
  if (labelCount <= 0) return 0
  return Math.ceil((start + labelCount) / labelsPerSheet(template))
}

/** Line under the PDF button, before the hint on printing at 100 % */
export function sheetSummary(labelCount: number, sheets: number): string {
  if (labelCount <= 0) return ""
  const labels = labelCount === 1 ? "Etikett" : "Etiketten"
  const sheetWord = sheets === 1 ? "Bogen" : "Bögen"
  return `${labelCount} ${labels} auf ${sheets} ${sheetWord}. `
}

export type StartLabelState = "used" | "printed" | "free"

/** A label in the start grid: already used, printed this time, or free */
export function startLabelState(
  index: number,
  start: number,
  labelCount: number,
): StartLabelState {
  if (index < start) return "used"
  if (index < start + labelCount) return "printed"
  return "free"
}

/** Row and column of a label, counted from 1 */
export function labelPosition(index: number, template: LabelTemplate) {
  return {
    row: Math.floor(index / template.columns) + 1,
    column: (index % template.columns) + 1,
  }
}

/** What the PDF prints: the collected labels, or only frames as a test page */
export type PdfKind = "labels" | "testPage"

/** Ids to ask the server about; a test page asks for none */
export function labelDataRequest(entries: LabelEntry[], kind: PdfKind) {
  const asked = kind === "labels" ? entries : []
  return {
    itemIds: asked.filter((e) => e.kind === "item").map((e) => e.id),
    locationIds: asked.filter((e) => e.kind === "location").map((e) => e.id),
  }
}

export type LabelData = {
  baseUrl: string
  items: { id: number; name: string }[]
  locations: { id: number; name: string; path: string[] }[]
}

/**
 * Turns the list into the labels to print, one per copy, with the current
 * names from the server. Entries the server no longer knows are skipped and
 * their names returned as missing.
 */
export function sheetLabels(
  entries: LabelEntry[],
  data: LabelData,
  fallbackBaseUrl: string,
): { labels: SheetLabel[]; missing: string[] } {
  // Without a configured address, use the one the app is opened under
  const baseUrl = data.baseUrl || fallbackBaseUrl
  const items = new Map(data.items.map((item) => [item.id, item]))
  const locations = new Map(data.locations.map((l) => [l.id, l]))

  const missing: string[] = []
  const labels = entries.flatMap((entry) => {
    const found = labelFor(entry, baseUrl, items, locations)
    if (!found) {
      missing.push(entry.name)
      return []
    }
    return Array.from({ length: entry.copies }, () => found)
  })
  return { labels, missing }
}

function labelFor(
  entry: LabelEntry,
  baseUrl: string,
  items: Map<number, LabelData["items"][number]>,
  locations: Map<number, LabelData["locations"][number]>,
): SheetLabel | null {
  if (entry.kind === "item") {
    const item = items.get(entry.id)
    return item
      ? { url: `${baseUrl}/i/${entry.id}`, name: item.name, path: null }
      : null
  }
  const location = locations.get(entry.id)
  return location
    ? {
        url: `${baseUrl}/l/${entry.id}`,
        name: location.name,
        path: location.path,
      }
    : null
}

/** PDF settings that depend on the kind: a test page is outlined and numbered */
export function pdfLook(kind: PdfKind, outlines: boolean) {
  return {
    outlines: outlines || kind === "testPage",
    numbered: kind === "testPage",
  }
}

/** File name of the downloaded PDF; `now` dates a label PDF (UTC day) */
export function pdfFileName(
  kind: PdfKind,
  template: LabelTemplate,
  now: Date,
): string {
  return kind === "labels"
    ? `etiketten-${now.toISOString().slice(0, 10)}.pdf`
    : `probeseite-${template.id}.pdf`
}
