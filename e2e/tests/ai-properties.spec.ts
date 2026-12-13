import path from "node:path"
import { fileURLToPath } from "node:url"
import { expect, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { addItem } from "../fixtures/records"

// The AI suggests properties (AI-008). The fake AI suggests "spannung",
// "Drehmoment" and a weight it doesn't know
const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-small.jpg",
)

test.describe("Properties suggested by the AI", () => {
  test("offers known names in their spelling, marks new ones and keeps what was entered", async ({
    authenticatedPage: page,
  }) => {
    // Another item has the name "Spannung" already
    await addItem({
      name: uniqueName("Netzteil"),
      properties: [{ name: "Spannung", value: "12 V" }],
    })
    await page.goto("/items/add")
    await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
    await page.getByRole("button", { name: "Eigenschaft hinzufügen" }).click()
    await page.getByLabel("Name der Eigenschaft 1").fill("Drehmoment")
    await page.getByLabel("Wert der Eigenschaft 1").fill("40 Nm")

    await page.getByLabel("Bild auswählen").setInputFiles(photo)
    const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
    const use = cropper.getByRole("button", { name: "Nutzen" })
    await expect(use).toBeEnabled()
    await use.click()
    await page.getByRole("button", { name: "KI-Analyse starten" }).click()
    await page
      .getByRole("dialog", { name: "Ist es eins von diesen?" })
      .getByRole("button", { name: "Keins davon" })
      .click()

    const suggestion = page.getByRole("group", {
      name: "KI-Vorschlag für Eigenschaften",
    })
    await expect(suggestion.getByRole("listitem")).toHaveText([
      "Spannung: 18 V",
      "Drehmoment: 50 Nm (neu)",
    ])

    await suggestion.getByRole("button", { name: "Übernehmen" }).click()
    await expect(suggestion).toHaveCount(0)
    await expect(page.getByLabel("Wert der Eigenschaft 1")).toHaveValue("40 Nm")
    await expect(page.getByLabel("Name der Eigenschaft 2")).toHaveValue(
      "Spannung",
    )
    await expect(page.getByLabel("Wert der Eigenschaft 2")).toHaveValue("18 V")
    await expect(page.getByLabel("Name der Eigenschaft 3")).toHaveCount(0)
  })
})
