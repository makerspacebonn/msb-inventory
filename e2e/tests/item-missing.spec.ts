import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { chooseMore } from "../fixtures/itemPage"
import { uniqueName } from "../fixtures/names"

// Reporting an item that isn't at its location (UX-016). Each test uses its
// own item; seed data: Werkstatt → Werkbank 2 (no image)

/** Adds an item in "Werkbank 2" and returns the path of its page */
async function addItem(page: Page, name: string) {
  await page.goto("/items/add")
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page.getByRole("button", { name: "Weiter zum Ort" }).click()
  await page.getByRole("button", { name: "Werkstatt", exact: true }).click()
  await page.getByRole("button", { name: "Werkbank 2", exact: true }).click()
  await expect(
    page.getByRole("heading", { level: 2, name: "Werkbank 2", exact: true }),
  ).toBeVisible()
  await page.getByRole("button", { name: "Hier ablegen" }).click()
  await expect(page).toHaveURL(/\/i\/\d+$/)
  return new URL(page.url()).pathname
}

const reportButton = (page: Page) =>
  page.getByRole("button", { name: "Nicht da", exact: true })
const notice = (page: Page) => page.getByRole("region", { name: "Vermisst" })

async function report(page: Page) {
  await reportButton(page).click()
  await expect(notice(page)).toBeVisible()
}

test.describe("Items reported missing", () => {
  test("one click reports an item, another one takes it back", async ({
    authenticatedPage: page,
    browser,
  }) => {
    const path = await addItem(page, uniqueName("Verschollen"))
    await report(page)
    await expect(notice(page)).toContainText(
      /gemeldet am \d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr/,
    )
    await expect(reportButton(page)).toHaveCount(0)

    // Visitors see the report, but can't change it
    const visitor = await browser.newPage()
    await visitor.goto(new URL(path, page.url()).href)
    await expect(notice(visitor)).toBeVisible()
    await expect(notice(visitor).getByRole("button")).toHaveCount(0)
    await expect(notice(visitor).getByRole("link")).toHaveCount(0)
    await visitor.close()

    await notice(page).getByRole("button", { name: "Wieder da" }).click()
    await expect(reportButton(page)).toBeVisible()
    await page.reload()
    await expect(reportButton(page)).toBeVisible()
    await expect(notice(page)).toHaveCount(0)
  })

  test("the item list can show only missing items", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Vermisstes")
    await addItem(page, name)
    await report(page)

    await page.goto("/items")
    await page
      .getByRole("link", { name: "Nur vermisste Items anzeigen" })
      .click()

    const tile = page
      .getByRole("main")
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name, exact: true }) })
    await expect(tile).toContainText("Vermisst")
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: "Akkuschrauber Bosch", exact: true }),
    ).toHaveCount(0)

    await page
      .getByRole("link", { name: 'Filter "Vermisst" entfernen' })
      .click()
    await expect(page).toHaveURL("/items")
  })

  test("choosing a location ends the report, removing it doesn't", async ({
    authenticatedPage: page,
  }) => {
    const path = await addItem(page, uniqueName("Umgezogen"))
    await report(page)

    await chooseMore(page, "Ort entfernen")
    await page.getByRole("button", { name: "Entfernen", exact: true }).click()
    await expect(page.getByText("Kein Ort hinterlegt")).toBeVisible()
    await expect(notice(page)).toBeVisible()

    await notice(page).getByRole("link", { name: "Woanders" }).click()
    // Adding the item made it a recent location. Going through "Werkstatt"
    // would show it twice, as soon as the sublocations are loaded
    await page
      .getByRole("list", { name: "Zuletzt verwendet" })
      .getByRole("button", { name: "Werkbank 2", exact: true })
      .click()
    await expect(
      page.getByRole("heading", { level: 2, name: "Werkbank 2", exact: true }),
    ).toBeVisible()
    await page.getByRole("button", { name: "Hier ablegen" }).click()

    await expect(page).toHaveURL(path)
    await expect(reportButton(page)).toBeVisible()
    await expect(notice(page)).toHaveCount(0)
  })

  test("an item without a location can't be reported", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    await page.getByLabel("Name", { exact: true }).fill(uniqueName("Nirgendwo"))
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await expect(page.getByText("Kein Ort hinterlegt")).toBeVisible()
    await expect(reportButton(page)).toHaveCount(0)
  })

  test("undoing that it's back restores the report", async ({
    adminPage: page,
  }) => {
    const name = uniqueName("Doch weg")
    const path = await addItem(page, name)
    await report(page)
    const reported = await notice(page)
      .getByText(/gemeldet am/)
      .textContent()
    await notice(page).getByRole("button", { name: "Wieder da" }).click()
    await expect(reportButton(page)).toBeVisible()

    // The newest of the two changes comes first
    await page.goto("/changelog")
    const entry = page
      .getByTestId("changelog-entry")
      .filter({ has: page.getByText(name, { exact: true }) })
      .first()
    await entry.getByRole("button", { expanded: false }).click()
    await expect(entry.getByTestId("changelog-diff")).toContainText(
      "Vermisst seit",
    )
    await entry.getByRole("button", { name: "Rückgängig" }).click()
    await page.getByRole("button", { name: "Ja, rückgängig machen" }).click()
    await expect(page.getByText("Änderung rückgängig gemacht")).toBeVisible()

    await page.goto(path)
    await expect(notice(page)).toContainText(reported ?? "missing text")
  })
})
