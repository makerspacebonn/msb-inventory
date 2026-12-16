import { expect, test } from "@playwright/test"
import { uniqueName } from "../fixtures/names"
import {
  addItem,
  addLocation,
  seededItemPage,
  seededLocationPage,
} from "../fixtures/records"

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
    for (const name of ["Alle Orte", "Werkstatt", "Werkbank 1"]) {
      await expect(
        page.getByRole("button", { name, exact: true }),
      ).toBeVisible()
    }
  })

  test("navigates back via the breadcrumb", async ({ page }) => {
    await page.goto(await seededLocationPage("Schublade 1", "Werkbank 1"))

    await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
    await expect(page).toHaveURL(await seededLocationPage("Werkstatt"))

    await page.getByRole("button", { name: "Alle Orte", exact: true }).click()
    await expect(page).toHaveURL("/locations")
    await expect(
      page.getByRole("button", { name: "Lager", exact: true }),
    ).toBeVisible()
  })

  test("shows the items stored at a location", async ({ page }) => {
    // Schublade 1 holds the Bohrmaschine (item 1) among others
    await page.goto(await seededLocationPage("Schublade 1", "Werkbank 1"))

    await expect(
      page.getByRole("heading", { name: /^Items hier/ }),
    ).toBeVisible()
    await page
      .getByRole("list", { name: "Items hier" })
      .getByRole("link", { name: /Bohrmaschine Makita/ })
      .click()
    await expect(page).toHaveURL(await seededItemPage("Bohrmaschine Makita"))
  })

  test("says calmly when a location holds nothing", async ({ page }) => {
    const id = await addLocation(uniqueName("Leer"))
    await page.goto(`/locations?id=${id}`)

    await expect(page.getByText("Hier liegt noch nichts.")).toBeVisible()
    await expect(
      page.getByRole("heading", { name: /^Items hier/ }),
    ).toHaveCount(0)
  })
})

test.describe("A location page shows the place first (UX-075)", () => {
  test("names the place as its heading with what it holds", async ({
    page,
  }) => {
    await page.goto(await seededLocationPage("Regal A"))
    await expect(
      page.getByRole("heading", { level: 1, name: "Regal A", exact: true }),
    ).toBeVisible()
    await expect(
      page.getByText(/^\d+ Unterorte?( · \d+ Items?)?$/),
    ).toBeVisible()
    // Searching all places is on the overview only
    await expect(page.getByPlaceholder("Ort suchen …")).toHaveCount(0)
    await page.getByRole("button", { name: "Alle Orte", exact: true }).click()
    await expect(
      page.getByRole("heading", { level: 1, name: "Orte", exact: true }),
    ).toBeVisible()
    await expect(page.getByPlaceholder("Ort suchen …")).toBeVisible()
  })

  test("says when a place doesn't exist (any more)", async ({ page }) => {
    await page.goto("/l/2147483000")
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Diesen Ort gibt es nicht (mehr)." }),
    ).toBeVisible()
    await expect(page.getByPlaceholder("Ort suchen …")).toBeVisible()
  })
})

test.describe("The contents of a place as rows (UX-078)", () => {
  test("sublocations say what they hold, items below them included", async ({
    page,
  }) => {
    const room = await addLocation(uniqueName("Raum"))
    const cupboard = await addLocation("Schrank", room)
    const box = await addLocation("Kiste", cupboard)
    await addLocation("Fach", cupboard)
    await addItem({ name: uniqueName("Im Schrank"), locationId: cupboard })
    await addItem({ name: uniqueName("In der Kiste"), locationId: box })

    await page.goto(`/locations?id=${room}`)
    const row = page
      .getByRole("list", { name: "Unterorte" })
      .getByRole("listitem")
      .filter({ hasText: "Schrank" })
    await expect(row).toContainText("2 Unterorte · 2 Items")
    // Only sublocations here, so no section for items
    await expect(
      page.getByRole("heading", { name: /^Items hier/ }),
    ).toHaveCount(0)
    await row.getByRole("button", { name: "Schrank", exact: true }).click()
    await expect(
      page.getByRole("heading", { level: 1, name: "Schrank" }),
    ).toBeVisible()
  })

  test("items show their state and can be narrowed from ten on", async ({
    page,
  }) => {
    const box = await addLocation(uniqueName("Kiste"))
    const word = `w${Date.now()}`
    for (let i = 1; i <= 9; i++) {
      await addItem({ name: `Schraube ${i}`, locationId: box })
    }
    await addItem({
      name: `Akku ${word}`,
      locationId: box,
      missingSince: new Date(),
    })

    await page.goto(`/locations?id=${box}`)
    const items = page.getByRole("list", { name: "Items hier" })
    await expect(items.getByRole("listitem")).toHaveCount(10)
    await expect(
      items.getByRole("listitem").filter({ hasText: word }),
    ).toContainText("Vermisst")

    await page.getByRole("searchbox", { name: "Items hier filtern" }).fill(word)
    await expect(items.getByRole("listitem")).toHaveCount(1)
    await expect(
      page.getByRole("heading", { name: /^Items hier/ }),
    ).toContainText("1 von 10")
  })

  test("a place with few items offers no filter", async ({ page }) => {
    const box = await addLocation(uniqueName("Kiste"))
    await addItem({ name: uniqueName("Einzeln"), locationId: box })
    await page.goto(`/locations?id=${box}`)
    await expect(
      page.getByRole("list", { name: "Items hier" }).getByRole("listitem"),
    ).toHaveCount(1)
    await expect(
      page.getByRole("searchbox", { name: "Items hier filtern" }),
    ).toHaveCount(0)
  })
})
