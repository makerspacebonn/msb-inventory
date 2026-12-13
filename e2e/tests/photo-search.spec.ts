import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"

// In the E2E environment the AI answer is fixed (scripts/fake-ai.ts), after
// a first model that always fails: every photo is recognized as an
// "Akkuschrauber" by Bosch in "Elektrowerkzeug", tagged Werkzeug, Schrauben
// and Elektro.
// In the seed data, "Akkuschrauber Bosch" matches all of that.
const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

const cropper = (page: Page) =>
  page.getByRole("dialog", { name: "Bild zuschneiden" })

const searchPhotoWidth = (page: Page) =>
  page
    .getByRole("img", { name: "Suchfoto" })
    .evaluate((img: HTMLImageElement) => img.naturalWidth)

async function expectSearchPhotoWidth(page: Page, width: number) {
  await expect.poll(() => searchPhotoWidth(page)).toBe(width)
}

test.describe("Search by photo", () => {
  test("finds matching items for a photo, best match first", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items")
    // The camera sits in the search field and is easy to hit (UX-051)
    const camera = page
      .getByRole("search")
      .getByRole("link", { name: "Mit Foto suchen" })
    const box = await camera.boundingBox()
    expect(box?.width).toBeGreaterThanOrEqual(44)
    expect(box?.height).toBeGreaterThanOrEqual(44)
    await camera.click()
    await expect(
      page.getByRole("heading", { name: "Mit Foto suchen" }),
    ).toBeVisible()

    await page.getByLabel("Foto für die Suche").setInputFiles(photo)
    await cropper(page).getByRole("button", { name: "Ganzes Foto" }).click()

    await expect(page.getByText("Erkannt:")).toBeVisible()
    await expectSearchPhotoWidth(page, 120)
    await expect(page.getByText("Akkuschrauber", { exact: true })).toBeVisible()
    await expect(
      page.getByText(/passende Items?, beste Treffer zuerst/),
    ).toBeVisible()
    await expect(
      page.getByRole("main").getByRole("listitem").first(),
    ).toContainText("Akkuschrauber Bosch")
    // Unrelated items aren't listed
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: "Filament PLA Schwarz" }),
    ).toHaveCount(0)
  })

  test("crops the photo before searching", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/photo")
    await page.getByLabel("Foto für die Suche").setInputFiles(photo)

    // Zooming in keeps the photo's scale, so the crop is narrower than the
    // 120 px photo
    const use = cropper(page).getByRole("button", { name: "Nutzen" })
    // Enabled once the cropper has measured the image
    await expect(use).toBeEnabled()
    // The crop area (react-easy-crop's own test id) zooms on the wheel
    await cropper(page).getByTestId("cropper").hover()
    await page.mouse.wheel(0, -500)
    await use.click()

    await expect(
      page.getByText(/passende Items?, beste Treffer zuerst/),
    ).toBeVisible()
    await expect.poll(() => searchPhotoWidth(page)).toBeLessThan(120)

    // Another part can be chosen for the next search
    await page.getByRole("button", { name: "Ausschnitt" }).click()
    await expect(cropper(page)).toBeVisible()
    await cropper(page).getByRole("button", { name: "Abbrechen" }).click()
    await expect(cropper(page)).toBeHidden()
    await expect(
      page.getByRole("main").getByRole("listitem").first(),
    ).toContainText("Akkuschrauber Bosch")
  })

  test("isn't offered to visitors", async ({ page }) => {
    await page.goto("/items")
    await expect(
      page.getByRole("searchbox", { name: "Items suchen" }),
    ).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Mit Foto suchen" }),
    ).toHaveCount(0)

    await page.goto("/items/photo")
    await expect(
      page.getByRole("heading", { name: "Dafür musst du angemeldet sein." }),
    ).toBeVisible()
    await expect(
      page.getByRole("main").getByRole("link", { name: "Anmelden" }),
    ).toBeVisible()
  })
})
