import { expect, test } from "@playwright/test"
import { seededItemPage, seededLocationPage } from "../fixtures/records"

// Seed: Werkstatt → Werkbank 1 → Schublade 1;
// root locations are Werkstatt, Lager and Büro
test.describe("Locations Page", () => {
  test("shows the root locations", async ({ page }) => {
    await page.goto("/locations")

    for (const name of ["Werkstatt", "Lager", "Büro"]) {
      await expect(
        page.getByRole("button", { name, exact: true }),
      ).toBeVisible()
    }
  })

  test("navigates down three levels of the hierarchy", async ({ page }) => {
    await page.goto("/locations")

    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    await expect(page).toHaveURL(await seededLocationPage("Werkstatt"))
    await expect(
      page.getByRole("heading", { name: "Werkstatt", exact: true }),
    ).toBeVisible()

    await page.getByRole("button", { name: "Werkbank 1", exact: true }).click()
    await expect(page).toHaveURL(await seededLocationPage("Werkbank 1"))
    await expect(
      page.getByRole("heading", { name: "Werkbank 1", exact: true }),
    ).toBeVisible()

    await page.getByRole("button", { name: "Schublade 1", exact: true }).click()
    await expect(page).toHaveURL(
      await seededLocationPage("Schublade 1", "Werkbank 1"),
    )
    await expect(
      page.getByRole("heading", { name: "Schublade 1", exact: true }),
    ).toBeVisible()
  })

  test("shows the path to the current location", async ({ page }) => {
    await page.goto(await seededLocationPage("Schublade 1", "Werkbank 1"))

    // The breadcrumb offers every level above the current location
    for (const name of ["Start", "Werkstatt", "Werkbank 1"]) {
      await expect(
        page.getByRole("button", { name, exact: true }),
      ).toBeVisible()
    }
  })

  test("navigates back via the breadcrumb", async ({ page }) => {
    await page.goto(await seededLocationPage("Schublade 1", "Werkbank 1"))

    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    await expect(page).toHaveURL(await seededLocationPage("Werkstatt"))

    await page.getByRole("button", { name: "Start", exact: true }).click()
    await expect(page).toHaveURL("/locations")
    await expect(
      page.getByRole("button", { name: "Lager", exact: true }),
    ).toBeVisible()
  })

  test("shows the items stored at a location", async ({ page }) => {
    // Schublade 1 holds the Bohrmaschine (item 1) among others
    await page.goto(await seededLocationPage("Schublade 1", "Werkbank 1"))

    await expect(
      page.getByRole("heading", { name: /^Items an diesem Ort \(\d+\)$/ }),
    ).toBeVisible()
    await page.getByRole("link", { name: /Bohrmaschine Makita/ }).click()
    await expect(page).toHaveURL(await seededItemPage("Bohrmaschine Makita"))
  })

  test("shows when a location holds no items", async ({ page }) => {
    // Büro has neither sublocations nor items
    await page.goto(await seededLocationPage("Büro"))

    await expect(
      page.getByRole("heading", { name: "Items an diesem Ort (0)" }),
    ).toBeVisible()
    await expect(page.getByText("Keine Items an diesem Ort")).toBeVisible()
  })
})
