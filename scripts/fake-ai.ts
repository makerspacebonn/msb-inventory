/**
 * Stands in for an AI provider in the e2e tests (docker-compose.e2e.yml),
 * with the OpenAI chat completions API. The model "broken" always fails, so
 * every AI test also covers the fallback to the next model; any other one
 * recognizes each photo as the same "Akkuschrauber". Of the two links it
 * suggests (a manual, a datasheet), it serves only the first, so the link check finds one (AI-005).
 * It also stands in for the product database (UX-050): it knows only the
 * barcode KNOWN_EAN.
 */
const KNOWN_EAN = "7630049200050"
const answer = {
  bezeichnung: "Akkuschrauber",
  hersteller: "Bosch",
  modell: null,
  seriennummer: null,
  kategorie: "Elektrowerkzeug",
  kategorie_neu: null,
  zustand: "gut",
  beschreibung_kurz: "",
  schlagworte: ["Werkzeug", "Schrauben", "Elektro"],
  // Not true of a cordless screwdriver, but lets the tests see the suggestion
  verbrauchsmaterial: true,
  links: [
    { art: "manual", url: "http://ai-e2e:8080/manuals/akkuschrauber.pdf" },
    { art: "datasheet", url: "http://ai-e2e:8080/manuals/gibt-es-nicht.pdf" },
  ],
  // One name the e2e seed gives other items, one new (AI-008)
  eigenschaften: [
    { name: "spannung", wert: "18 V" },
    { name: "Drehmoment", wert: "50 Nm" },
    { name: "Gewicht", wert: "unbekannt" },
  ],
  zusatzinfos: null,
}

Bun.serve({
  port: 8080,
  routes: {
    "/v1/chat/completions": {
      POST: async (request) => {
        const { model } = (await request.json()) as { model: string }
        if (model === "broken") {
          return Response.json({ error: "out of order" }, { status: 500 })
        }
        return Response.json({
          choices: [
            { message: { role: "assistant", content: JSON.stringify(answer) } },
          ],
        })
      },
    },
    // UPCitemdb's answers, shortened (UX-050)
    "/upc/lookup": (request) =>
      Response.json(
        new URL(request.url).searchParams.get("upc") === KNOWN_EAN
          ? {
              code: "OK",
              total: 1,
              items: [
                {
                  ean: KNOWN_EAN,
                  title: "Bosch Cordless Screwdriver 18V",
                  brand: "Bosch",
                  model: "PSR 18",
                  offers: [],
                },
              ],
            }
          : { code: "OK", total: 0, items: [] },
      ),
    "/manuals/akkuschrauber.pdf": new Response("%PDF-1.4", {
      headers: { "Content-Type": "application/pdf" },
    }),
  },
  fetch: () => new Response("Not found", { status: 404 }),
})
