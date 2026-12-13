import { expect, test } from "@playwright/test"
import { test as authTest } from "../fixtures/auth.fixture"
import { seededItemPage, seededLocationPage } from "../fixtures/records"

// "Bohrmaschine Makita" from the seed data is stored in
// Werkstatt → Werkbank 1 → Schublade 1
test.describe("Item Detail Page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(await seededItemPage("Bohrmaschine Makita"))
  })

  test("shows the item name", async ({ page }) => {
    await expect(page).toHaveTitle("Bohrmaschine Makita | MSB Inventar")
    await expect(
      page.getByRole("heading", { level: 1, name: "Bohrmaschine Makita" }),
    ).toBeVisible()
  })

  test("names manufacturer and model under the name", async ({ page }) => {
    await expect(page.getByText("Makita · HR2470")).toBeVisible()
  })

  test("folds the details away until asked", async ({ page }) => {
    await expect(page.getByText("Hersteller:")).toBeHidden()
    await page.getByText("Details", { exact: true }).click()
    await expect(page.getByText("Hersteller:")).toBeVisible()
    await expect(page.getByText("HR2470", { exact: true })).toBeVisible()
  })

  test("shows the description", async ({ page }) => {
    await expect(
      page.getByText("Professionelle Schlagbohrmaschine mit 18V Akku"),
    ).toBeVisible()
  })

  test("shows the tags", async ({ page }) => {
    for (const tag of ["Werkzeug", "Elektro", "Bohren"]) {
      await expect(page.getByText(tag, { exact: true })).toBeVisible()
    }
  })

  test("shows the full location path", async ({ page }) => {
    for (const location of ["Werkstatt", "Werkbank 1", "Schublade 1"]) {
      await expect(page.getByText(location, { exact: true })).toBeVisible()
    }
  })

  test("opens the innermost location from its name", async ({ page }) => {
    await page.getByRole("link", { name: "Schublade 1", exact: true }).click()

    await expect(page).toHaveURL(
      await seededLocationPage("Schublade 1", "Werkbank 1"),
    )
    await expect(
      page.getByRole("heading", { name: "Schublade 1", exact: true }),
    ).toBeVisible()
  })

  test("shows the way to the location from the outside inwards", async ({
    page,
  }) => {
    const way = page.getByRole("region", { name: "Wo finde ich es?" })
    // The innermost location is large, the outer ones lead there
    await expect(
      way.getByRole("link", { name: "Schublade 1", exact: true }),
    ).toBeVisible()
    await expect(way.getByRole("listitem")).toHaveText([
      "Werkstatt",
      "Werkbank 1",
    ])
  })

  test("shows no QR code to visitors", async ({ page }) => {
    await expect(
      page.getByRole("heading", { level: 1, name: "Bohrmaschine Makita" }),
    ).toBeVisible()
    await expect(page.getByRole("heading", { name: "QR-Code" })).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Mehr", exact: true }),
    ).toHaveCount(0)
  })

  test("does not offer editing when unauthenticated", async ({ page }) => {
    await expect(
      page.getByRole("heading", { level: 1, name: "Bohrmaschine Makita" }),
    ).toBeVisible()
    await expect(page.getByRole("link", { name: "Bearbeiten" })).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Item löschen" }),
    ).toHaveCount(0)
  })
})

// Changing an item's location is only offered to logged-in users
test.describe("Item location buttons", () => {
  const locationHeading = (page: import("@playwright/test").Page) =>
    page.getByRole("heading", { name: "Wo finde ich es?" })
  const remove = (page: import("@playwright/test").Page) =>
    page
      .getByRole("dialog", { name: "Mehr" })
      .getByRole("button", { name: "Ort entfernen" })

  test("aren't shown to visitors", async ({ page }) => {
    await page.goto(await seededItemPage("Bohrmaschine Makita"))
    await expect(locationHeading(page)).toBeVisible()

    await expect(page.getByRole("link", { name: "Ort ändern" })).toHaveCount(0)
    await expect(
      page.getByRole("button", { name: "Mehr", exact: true }),
    ).toHaveCount(0)
  })

  authTest("are shown to logged-in users", async ({ authenticatedPage }) => {
    await authenticatedPage.goto(await seededItemPage("Bohrmaschine Makita"))
    await expect(locationHeading(authenticatedPage)).toBeVisible()

    await expect(
      authenticatedPage.getByRole("link", { name: "Ort ändern" }),
    ).toBeVisible()
    await authenticatedPage
      .getByRole("button", { name: "Mehr", exact: true })
      .click()
    await expect(remove(authenticatedPage)).toBeVisible()
  })

  authTest(
    "keep the QR code and printing a label in the menu, apart (UX-060)",
    async ({ authenticatedPage: page }) => {
      await page.goto(await seededItemPage("Bohrmaschine Makita"))
      const menu = page.getByRole("dialog", { name: "Mehr" })

      await page.getByRole("button", { name: "Mehr", exact: true }).click()
      await menu.getByRole("button", { name: "QR-Code", exact: true }).click()
      const qr = page.getByRole("dialog", { name: "QR-Code" })
      await expect(
        qr.getByRole("button", { name: "PNG herunterladen" }),
      ).toBeVisible()
      await expect(qr.getByRole("button", { name: /drucken/i })).toHaveCount(0)
      await page.keyboard.press("Escape")

      await page.getByRole("button", { name: "Mehr", exact: true }).click()
      await menu.getByRole("button", { name: "Etikett drucken" }).click()
      const print = page.getByRole("dialog", { name: "Etikett drucken?" })
      await expect(print).toContainText("„Bohrmaschine Makita“")
      // Without a broker no printer reports, so printing is blocked with a reason
      await expect(print).toContainText("Kein Labeldrucker gefunden.")
      await expect(
        print.getByRole("button", { name: "Drucken" }),
      ).toBeDisabled()
    },
  )
})

test.describe("Missing Item", () => {
  test("tells the user the item doesn't exist", async ({ page }) => {
    await page.goto("/i/99999")

    await expect(
      page.getByRole("heading", { name: "Item nicht gefunden" }),
    ).toBeVisible()
    await page.getByRole("link", { name: "Zu allen Items" }).click()
    await expect(page).toHaveURL("/items")
  })
})
