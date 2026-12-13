import z from "zod/v4"
import type { ItemProperty } from "../app/types"
import { LINK_KINDS } from "./itemLinks"
import { MAX_SUGGESTED_PROPERTIES } from "./itemProperties"
import type { ProductInfo } from "./productLookup"
import { MAX_SUGGESTED_TAGS } from "./tagRules"

/**
 * Prompt and response format for describing an item from a photo.
 * Existing categories and tags are passed in so the AI reuses the
 * inventory's vocabulary instead of inventing new words.
 */
export function buildItemPrompt({
  categories,
  topTags,
  propertyNames = [],
  pictureCount = 1,
  product,
}: {
  categories: string[]
  topTags: string[]
  /** Property names other items have, most used first (AI-008) */
  propertyNames?: string[]
  /** Several pictures show the same item from different sides */
  pictureCount?: number
  /** What a product database knows of its barcode (UX-050) */
  product?: ProductInfo
}): string {
  const categoryRule =
    categories.length > 0
      ? `"kategorie": Wähle genau eine passende Kategorie aus der vorgegebenen Liste.
Nur wenn wirklich keine passt, wähle "Sonstiges" und schlage in "kategorie_neu" eine neue, allgemeine Kategorie vor. Sonst ist "kategorie_neu" null.`
      : `"kategorie": Eine allgemeine Kategorie, z.B. "Messtechnik" oder "Handwerkzeug". "kategorie_neu" ist null.`

  const tagVocabulary =
    topTags.length > 0
      ? `\nBereits verwendete Schlagworte: nimm diese, in dieser Schreibweise, wenn sie passen, statt neue zu erfinden:\n${topTags.join(", ")}\n`
      : ""

  const propertyVocabulary =
    propertyNames.length > 0
      ? `\nBereits verwendete Namen für Eigenschaften: nimm diese, in dieser Schreibweise, wenn sie passen:\n${propertyNames.join(", ")}\n`
      : ""

  const subject =
    pictureCount === 0
      ? "Beschreibe einen Gegenstand für das Inventar eines Makerspace anhand der Produktdaten unten."
      : pictureCount > 1
        ? `Analysiere diese ${pictureCount} Bilder eines Gegenstands für das Inventar eines Makerspace.
Alle Bilder zeigen denselben Gegenstand, z.B. von verschiedenen Seiten oder mit Typenschild. Nutze die Details aller Bilder.`
        : "Analysiere dieses Bild eines Gegenstands für das Inventar eines Makerspace."

  return `${subject}${product ? productSection(product, pictureCount) : ""}
Gib nur Informationen an, die helfen, den Gegenstand zu identifizieren und wiederzufinden.

${categoryRule}

"beschreibung_kurz": 1–2 sachliche Sätze: was es ist und wofür man es benutzt.
Keine Werbesprache, keine Beschreibung von Farbe oder Aussehen.

"schlagworte": Höchstens ${MAX_SUGGESTED_TAGS} Suchbegriffe, lieber weniger: nur Wörter, die jemand eintippen würde, um genau diesen Gegenstand zu finden, und die NICHT schon in "bezeichnung" oder "beschreibung_kurz" stehen.
Besonders hilfreich: andere gebräuchliche Namen für den Gegenstand, Einsatzzweck, kompatible Systeme oder Schnittstellen (z.B. "Arduino", "I2C", "USB-C").
Nicht verwenden:
- Wörter aus "bezeichnung", "beschreibung_kurz", Kategorie, Hersteller oder Modell
- Farben und Materialien (z.B. "Schwarz", "Metall", "Kunststoff"), außer sie unterscheiden den Gegenstand wirklich
- Dinge, die nur im Hintergrund oder neben dem Gegenstand zu sehen sind (Tisch, Hand, Computer, Unterlage)
- reine Werte wie "36V", "320" oder "5 mm"
- sehr allgemeine Wörter, die auf viele Dinge im Makerspace passen, wie "Elektronik", "Elektrotechnik", "Werkstatt", "Handwerk", "Modul", "Bauteil", "Zubehör", "Gerät", "DIY", "Werkzeug"
- sehr spezielle Begriffe, nach denen kaum jemand sucht, wie Artikel- oder Teilenummern, Varianten oder Details, die nur dieses eine Stück beschreiben
${tagVocabulary}
Beispiel für einen Akku-Bohrschrauber von Makita mit der Bezeichnung "Akku-Bohrschrauber": ["Akkuschrauber", "Bohrmaschine", "LXT"]

"verbrauchsmaterial": true, wenn der Gegenstand beim Benutzen aufgebraucht wird und nachgekauft werden muss,
z.B. Kleber, Filament, Lötzinn, Schrauben, Schleifpapier, Kabelbinder. false für Werkzeuge, Geräte und Bauteile, die bleiben.

"links": Höchstens 5 Links, die beim Benutzen dieses Gegenstands helfen, jeweils mit ihrer Art:
"manual" (Bedienungsanleitung, Handbuch, Wiki), "product" (Produktseite des Herstellers), "datasheet" (Datenblatt),
"video" (Anleitungsvideo), "shop" (Bezugsquelle für Ersatzteile oder Verbrauchsmaterial), "other" (sonst Hilfreiches).
Nur vollständige Adressen mit https://, die du sicher kennst, bevorzugt vom Hersteller. Keine erfundenen Adressen; lieber keine Links als falsche.

"eigenschaften": Technische Daten, die nur manche Dinge haben und nach denen man vergleicht, jeweils mit "name" und "wert",
z.B. {"name": "Spannung", "wert": "18 V"}, {"name": "Durchmesser", "wert": "6 mm"}, {"name": "Arbeitsspeicher", "wert": "16 GB"}, {"name": "Betriebssystem", "wert": "Windows 11"}.
Nur Werte, die auf den Bildern zu lesen sind (z.B. auf dem Typenschild) oder die du für genau dieses Modell sicher weißt. Nicht raten; lieber keine Eigenschaft als eine falsche.
Nicht als Eigenschaft: Hersteller, Modell, Seriennummer, Zustand. Höchstens ${MAX_SUGGESTED_PROPERTIES} Eigenschaften.
${propertyVocabulary}
"zusatzinfos": Weitere nützliche Infos, die nirgends sonst stehen. Wiederhole keine Eigenschaften.

Wenn etwas unbekannt ist, verwende null.`
}

/** The barcode's product data, to be judged: it comes from shops (UX-050) */
function productSection(product: ProductInfo, pictureCount: number): string {
  const lines = [
    ["Titel", product.title],
    ["Marke", product.brand],
    ["Modell", product.model],
    ["Beschreibung", product.description],
    ["Kategorie im Shop", product.category],
    ...product.offerTitles.map((title) => ["Titel in einem Shop", title]),
  ]
    .filter(([, value]) => value)
    .map(([label, value]) => `- ${label}: ${value}`)
  const trust =
    pictureCount > 0
      ? "Wenn sie nicht zu den Bildern passen, gelten die Bilder."
      : "Übernimm nur, was plausibel zusammenpasst."
  return `

Produktdaten zum Barcode ${product.ean}, aus Shop-Daten (oft englisch, manchmal fehlerhaft). ${trust}
Schreibe "bezeichnung" und "beschreibung_kurz" auf Deutsch, ohne Marketing-Zusätze, Artikelnummern oder Shop-Codes im Namen.
${lines.join("\n")}
`
}

/**
 * The AI's answer: sent along as JSON schema, and used to check what comes
 * back. Every field is required, as OpenAI's strict mode demands; unknown
 * ones are null
 */
export function itemAnswerSchema(categories: string[]) {
  return z.object({
    bezeichnung: z.string(),
    hersteller: z.string().nullable(),
    modell: z.string().nullable(),
    seriennummer: z.string().nullable(),
    kategorie: categories.length > 0 ? z.enum(categories) : z.string(),
    /** Only set when no existing category fits */
    kategorie_neu: z.string().nullable(),
    zustand: z.enum(["neu", "gut", "gebraucht", "defekt"]),
    beschreibung_kurz: z.string(),
    schlagworte: z.array(z.string()),
    verbrauchsmaterial: z
      .boolean()
      .describe("Wird beim Benutzen aufgebraucht und muss nachgekauft werden"),
    links: z
      .array(
        z.object({
          art: z.enum(LINK_KINDS),
          url: z.string(),
        }),
      )
      .describe(
        "Links, die beim Benutzen helfen: Anleitung, Herstellerseite, Datenblatt, Video",
      ),
    eigenschaften: z
      .array(z.object({ name: z.string(), wert: z.string().nullable() }))
      .describe(
        "Technische Daten mit Name und Wert, z.B. Spannung: 18 V (AI-008)",
      ),
    zusatzinfos: z
      .string()
      .nullable()
      .describe(
        "Weitere nützliche Infos, die nicht in den Eigenschaften stehen",
      ),
  })
}

export type AiItemDescription = z.infer<ReturnType<typeof itemAnswerSchema>>

/** The AI's answer as the item form gets it, after the app's checks */
export type ItemSuggestion = Omit<AiItemDescription, "eigenschaften"> & {
  eigenschaften: ItemProperty[]
  /** Property names other items have, so new ones stand out (AI-008) */
  knownPropertyNames: string[]
}

/**
 * The answer with null where the AI wrote nothing or the word "null": local
 * models do that now and then (gemma4:26b, 2026-12-08)
 */
export function withRealNulls(answer: AiItemDescription): AiItemDescription {
  const clean = (text: string | null) =>
    text && !/^\s*(null)?\s*$/i.test(text) ? text : null
  return {
    ...answer,
    hersteller: clean(answer.hersteller),
    modell: clean(answer.modell),
    seriennummer: clean(answer.seriennummer),
    kategorie_neu: clean(answer.kategorie_neu),
    zusatzinfos: clean(answer.zusatzinfos),
  }
}
