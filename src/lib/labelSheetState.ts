import z from "zod/v4"

// A user's label sheet: the items and locations collected for the next
// print, whether they are collecting while browsing, and the next free label
// on each sheet type. It is stored per user, so it is the same on every
// device. The client applies a change right away and the server applies the
// same change to the stored sheet, so both use this one function.

export const MAX_ENTRIES = 1000
export const MAX_COPIES = 99

const kind = z.enum(["item", "location"])
const id = z.number().int().positive()
const name = z.string().max(500)
const templateId = z.string().min(1).max(100)

export const labelEntrySchema = z.object({
  kind,
  id,
  name,
  copies: z.number().int().min(1).max(MAX_COPIES),
})

export const labelSheetStateSchema = z.object({
  collecting: z.boolean(),
  entries: z.array(labelEntrySchema).max(MAX_ENTRIES),
  startByTemplate: z.record(templateId, z.number().int().min(0).max(999)),
})

export type LabelEntryKind = z.infer<typeof kind>
export type LabelEntry = z.infer<typeof labelEntrySchema>
export type LabelSheetState = z.infer<typeof labelSheetStateSchema>

export const labelSheetChangeSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("add"),
    entries: z.array(z.object({ kind, id, name })).max(MAX_ENTRIES),
  }),
  z.object({ type: z.literal("remove"), kind, id }),
  z.object({
    type: z.literal("setCopies"),
    kind,
    id,
    copies: z.number(),
  }),
  z.object({ type: z.literal("clear") }),
  z.object({ type: z.literal("setCollecting"), collecting: z.boolean() }),
  z.object({
    type: z.literal("setStart"),
    templateId,
    start: z.number().int().min(0).max(999),
  }),
])

export type LabelSheetChange = z.infer<typeof labelSheetChangeSchema>

export const EMPTY_LABEL_SHEET: LabelSheetState = {
  collecting: false,
  entries: [],
  startByTemplate: {},
}

const same =
  (kind: LabelEntryKind, id: number) =>
  (entry: { kind: LabelEntryKind; id: number }) =>
    entry.kind === kind && entry.id === id

/** The sheet after a change; the old state is left as it is */
export function applyLabelSheetChange(
  state: LabelSheetState,
  change: LabelSheetChange,
): LabelSheetState {
  switch (change.type) {
    case "add": {
      const fresh = change.entries.filter(
        (entry, index, all) =>
          !state.entries.some(same(entry.kind, entry.id)) &&
          all.findIndex(same(entry.kind, entry.id)) === index,
      )
      const room = MAX_ENTRIES - state.entries.length
      return {
        ...state,
        entries: [
          ...state.entries,
          ...fresh.slice(0, room).map((entry) => ({ ...entry, copies: 1 })),
        ],
      }
    }
    case "remove":
      return {
        ...state,
        entries: state.entries.filter(
          (entry) => !same(change.kind, change.id)(entry),
        ),
      }
    case "setCopies": {
      const copies = Math.min(
        MAX_COPIES,
        Math.max(1, Math.round(change.copies) || 1),
      )
      return {
        ...state,
        entries: state.entries.map((entry) =>
          same(change.kind, change.id)(entry) ? { ...entry, copies } : entry,
        ),
      }
    }
    case "clear":
      // An empty list also ends collecting; the next free labels stay
      return { ...state, collecting: false, entries: [] }
    case "setCollecting":
      return { ...state, collecting: change.collecting }
    case "setStart":
      return {
        ...state,
        startByTemplate: {
          ...state.startByTemplate,
          [change.templateId]: change.start,
        },
      }
    default:
      return change satisfies never
  }
}
