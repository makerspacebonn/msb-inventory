/**
 * Stands in for an AI provider in the e2e tests (docker-compose.e2e.yml),
 * with the OpenAI chat completions API. The model "broken" always fails, so
 * every AI test also covers the fallback to the next model; any other one
 * recognizes each photo as the same "Akkuschrauber".
 */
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
  bedienungsanleitungen: [],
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
  },
})
