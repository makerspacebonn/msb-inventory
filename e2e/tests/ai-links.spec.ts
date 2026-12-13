import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"

// Links the AI suggests are checked before they are offered (AI-005). The
// fake AI suggests a manual and a datasheet and serves only the first
const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-small.jpg",
)
const existing = "http://ai-e2e:8080/manuals/akkuschrauber.pdf"
const missing = "http://ai-e2e:8080/manuals/gibt-es-nicht.pdf"

async function analyse(page: Page) {
  await page.goto("/items/add")
  // A photo chosen before the page has started would be lost
  await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
  await page.getByLabel("Bild auswählen").setInputFiles(photo)
  const cropper = page.getByRole("dialog", { name: "Bild zuschneiden" })
  const use = cropper.getByRole("button", { name: "Nutzen" })
  await expect(use).toBeEnabled()
  await use.click()
  await page.getByRole("button", { name: "KI-Analyse starten" }).click()
  // The stubbed AI answer "Akkuschrauber" resembles a seeded item
  await page
    .getByRole("dialog", { name: "Ist es eins von diesen?" })
    .getByRole("button", { name: "Keins davon" })
    .click()
  return page.getByRole("group", { name: "KI-Vorschlag für Links" })
}

test.describe("Links suggested by the AI", () => {
  test("marks links that don't exist and takes only the others", async ({
    authenticatedPage: page,
  }) => {
    const suggestion = await analyse(page)
    const rows = suggestion.getByRole("listitem")
    await expect(rows.filter({ hasText: existing })).toContainText("gefunden")
    // Each says what kind of link it is (UX-059)
    await expect(rows.filter({ hasText: existing })).toContainText("Anleitung")
    await expect(rows.filter({ hasText: missing })).toContainText("Datenblatt")
    await expect(rows.filter({ hasText: missing })).toContainText(
      "existiert nicht",
    )
    // Not offered as a link to open
    await expect(suggestion.getByRole("link", { name: missing })).toHaveCount(0)

    await suggestion.getByRole("button", { name: "Übernehmen" }).click()
    const urls = page.getByLabel("Adresse", { exact: true })
    await expect(urls).toHaveCount(1)
    await expect(urls).toHaveValue(existing)
    await expect(page.getByLabel("Art")).toHaveValue("manual")
  })

  test("shows the other suggestions while the links are checked", async ({
    authenticatedPage: page,
  }) => {
    // Hold the check back: the rest of the analysis must not wait for it
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await page.route(
      (url) => url.pathname.startsWith("/_serverFn/"),
      async (route) => {
        if (route.request().postData()?.includes(missing)) await held
        await route.continue()
      },
    )

    const suggestion = await analyse(page)
    await expect(
      page.getByRole("group", { name: "KI-Vorschlag: Akkuschrauber" }),
    ).toBeVisible()
    await expect(suggestion).toContainText("wird geprüft")

    release()
    await expect(suggestion).toContainText("existiert nicht")
  })
})
