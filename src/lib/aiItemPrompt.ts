import z from "zod/v4"
import { LINK_KINDS } from "./itemLinks"
import { MAX_SUGGESTED_TAGS } from "./tagRules"

/**
 * Prompt and response format for describing an item from a photo.
 * Existing categories and tags are passed in so the AI reuses the
 * inventory's vocabulary instead of inventing new words.
 */
export function buildItemPrompt({
  categories,
  topTags,
  pictureCount = 1,
}: {
  categories: string[]
  topTags: string[]
  /** Several pictures show the same item from different sides */
  pictureCount?: number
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

  const subject =
    pictureCount > 1
      ? `Analysiere diese ${pictureCount} Bilder eines Gegenstands für das Inventar eines Makerspace.
Alle Bilder zeigen denselben Gegenstand, z.B. von verschiedenen Seiten oder mit Typenschild. Nutze die Details aller Bilder.`
      : "Analysiere dieses Bild eines Gegenstands für das Inventar eines Makerspace."

  return `${subject}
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

Wenn etwas unbekannt ist, verwende null.`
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
    zusatzinfos: z
      .string()
      .nullable()
      .describe("Weitere nützliche Infos, z.B. technische Daten"),
  })
}

export type AiItemDescription = z.infer<ReturnType<typeof itemAnswerSchema>>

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
