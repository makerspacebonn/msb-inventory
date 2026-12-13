import z from "zod/v4"
import { markerSchema } from "./input"
import { completeWebAddress, isWebAddress, LINK_KINDS } from "./itemLinks"
import { MAX_ITEM_PICTURES } from "./itemPictures"
import { propertiesSchema } from "./itemProperties"
import { MAX_LINE_LENGTH, MAX_TEXT_LENGTH, tooLongMessage } from "./textLimits"

// Shared by the item form (client validation) and saveItem (server validation)

const line = z.string().max(MAX_LINE_LENGTH, tooLongMessage(MAX_LINE_LENGTH))
const text = z.string().max(MAX_TEXT_LENGTH, tooLongMessage(MAX_TEXT_LENGTH))

// A link's address is completed ("makita.de" → "https://makita.de") and
// must open as a web page (UX-059)
const linkSchema = z.object({
  url: z
    .string()
    .transform(completeWebAddress)
    .refine(isWebAddress, "Bitte eine Webadresse eingeben, z. B. makita.de"),
  name: line,
  type: z.enum(LINK_KINDS),
})

/** The longest limit an item's lending period can have, a year */
export const MAX_LENDING_DAYS = 365

export const itemSchema = z.object({
  id: z.number().optional(),
  // Spaces around it don't count, so a name of only spaces is empty
  name: z
    .string()
    .trim()
    .min(1, "Muss mindestens einen Buchstaben haben!")
    .max(MAX_LINE_LENGTH, tooLongMessage(MAX_LINE_LENGTH)),
  description: text.optional(),
  // All pictures in order, the main one first; left out, they stay as they are
  pictures: z
    .array(
      z.union([
        z.object({ path: z.string() }),
        z.object({ upload: z.string() }),
      ]),
    )
    .max(MAX_ITEM_PICTURES, `Höchstens ${MAX_ITEM_PICTURES} Bilder`)
    .optional(),
  // Where a new item goes, saved with it, so it's one change in the changelog
  locationId: z.number().int().positive().optional(),
  parentLocationMarker: markerSchema.nullable().optional(),
  // Checked as a whole, so the message appears at the tags field
  tags: z
    .array(z.string())
    .refine(
      (tags) => tags.every((tag) => tag.length <= MAX_LINE_LENGTH),
      tooLongMessage(MAX_LINE_LENGTH),
    )
    .optional(),
  manufacturer: line.optional(),
  model: line.optional(),
  category: line.optional(),
  // Only consumables can be reported as used up (UX-017)
  consumable: z.boolean().optional(),
  // Lending rules (LEND-002)
  lendable: z.boolean().optional(),
  maxLendingDays: z
    .number("Bitte eine Zahl von Tagen angeben")
    .int("Bitte ganze Tage angeben")
    .min(1, "Mindestens 1 Tag")
    .max(MAX_LENDING_DAYS, `Höchstens ${MAX_LENDING_DAYS} Tage`)
    .nullable()
    .optional(),
  links: z.array(linkSchema).optional(),
  properties: propertiesSchema.optional(),
  morestuff: text.optional(),
})

export type ItemFormData = z.infer<typeof itemSchema>
