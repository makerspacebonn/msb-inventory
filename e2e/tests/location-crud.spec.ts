import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { COMPUTER, PHONE } from "../fixtures/devices"
import { chooseMore } from "../fixtures/itemPage"
import { seededLocationPage } from "../fixtures/records"

const openMore = async (page: Page) => {
  await page.getByRole("button", { name: "Mehr", exact: true }).click()
  return page.getByRole("dialog", { name: "Mehr" })
}

test.describe("Location Management (Authenticated)", () => {
  test("offers adding an image to a location", async ({
    authenticatedPage: page,
  }) => {
    await page.goto(await seededLocationPage("Werkstatt"))

    // Chosen on the edit page, saved with the rest (UX-080)
    await chooseMore(page, "Bild hinzufügen")
    await expect(
      page.getByRole("heading", { name: "Foto wählen" }),
    ).toBeVisible()
    // Nothing to take over before an image is chosen
    await expect(
      page.getByRole("button", { name: "Übernehmen" }),
    ).toBeDisabled()

    await page.getByRole("button", { name: "Abbrechen" }).click()
    await expect(
      page.getByRole("heading", { name: "Ort bearbeiten" }),
    ).toBeVisible()
  })

  test("creates a location with a description", async ({
    authenticatedPage: page,
  }) => {
    const name = `E2E Neu ${Date.now()}`
    await page.goto("/locations")

    await page.getByRole("button", { name: "Neuer Ort" }).click()
    await page.getByLabel("Name", { exact: true }).fill(name)
    await page.getByLabel("Beschreibung").fill("Kiste unter dem Tisch")
    await page.getByRole("button", { name: "Anlegen" }).click()

    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
    await expect(page.getByText("Kiste unter dem Tisch")).toBeVisible()
  })

  test("refuses a name of only spaces", async ({ authenticatedPage: page }) => {
    await page.goto("/locations")
    await page.getByRole("button", { name: "Neuer Ort" }).click()
    await page.getByLabel("Name", { exact: true }).fill("   ")

    await expect(page.getByRole("button", { name: "Anlegen" })).toBeDisabled()
  })

  test("offers deleting an empty location", async ({
    authenticatedPage: page,
  }) => {
    // Büro has neither sublocations nor items
    await page.goto(await seededLocationPage("Büro"))

    const more = await openMore(page)
    await expect(
      more.getByRole("button", { name: "Ort löschen" }),
    ).toBeEnabled()
  })

  test("prevents deleting a location with sublocations", async ({
    authenticatedPage: page,
  }) => {
    // Werkstatt has sublocations
    await page.goto(await seededLocationPage("Werkstatt"))

    // Listed, but blocked, saying why (UX-076)
    const more = await openMore(page)
    const remove = more.getByRole("button", { name: "Ort löschen" })
    await expect(remove).toBeDisabled()
    await expect(remove).toHaveAccessibleDescription(
      /^Geht erst, wenn er leer ist: \d+ Unterorte?/,
    )
  })

  test("prevents deleting a location with items", async ({
    authenticatedPage: page,
  }) => {
    // Schublade 1 has items but no sublocations
    await page.goto(await seededLocationPage("Schublade 1", "Werkbank 1"))

    const more = await openMore(page)
    const remove = more.getByRole("button", { name: "Ort löschen" })
    await expect(remove).toBeDisabled()
    await expect(remove).toHaveAccessibleDescription(
      /^Geht erst, wenn er leer ist: \d+ Items?$/,
    )
  })
})

test.describe("Where the location's actions are (UX-076)", () => {
  test("on a phone at the bottom of the screen, within thumb reach", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(PHONE)
    await page.goto(await seededLocationPage("Werkstatt"))
    for (const action of [
      page.getByRole("link", { name: "Bearbeiten", exact: true }),
      page.getByRole("button", { name: "Mehr", exact: true }),
    ]) {
      const box = await action.boundingBox()
      expect(box?.y).toBeGreaterThan(PHONE.height - 100)
    }
  })

  test("on a computer next to the heading", async ({
    authenticatedPage: page,
  }) => {
    await page.setViewportSize(COMPUTER)
    await page.goto(await seededLocationPage("Werkstatt"))
    const heading = await page
      .getByRole("heading", { level: 1, name: "Werkstatt" })
      .boundingBox()
    const edit = await page
      .getByRole("link", { name: "Bearbeiten", exact: true })
      .boundingBox()
    expect(Math.abs((edit?.y ?? 0) - (heading?.y ?? 999))).toBeLessThan(40)
  })
})

test.describe("Location Management (Unauthenticated)", () => {
  test("offers no management actions", async ({ page }) => {
    await page.goto(await seededLocationPage("Büro"))

    await expect(
      page.getByRole("heading", { name: "Büro", exact: true }),
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Mehr" })).toHaveCount(0)
    await expect(page.getByRole("link", { name: "Bearbeiten" })).toHaveCount(0)
    // They learn that logging in lets them (UX-076)
    await expect(
      page.getByText(
        "Melde dich an, um Dinge einzuräumen und Orte zu bearbeiten.",
      ),
    ).toBeVisible()
  })
})
