import { expect, type Page, test } from "@playwright/test"

// Seed items 11-35 are named "Test Item N"
const seededTestItems = (page: Page) =>
  page.getByRole("link", { name: /^Test Item \d+$/ })

/**
 * Scrolls through the list until it shows seeded items. The newest come
 * first, so items added by other tests can fill the first pages
 */
async function scrollToSeededItems(page: Page) {
  await expect(async () => {
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded()
    await expect(seededTestItems(page).first()).toBeVisible({ timeout: 300 })
  }).toPass({ timeout: 5000 })
}

test.describe("Items Page", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/items")
  })

  test("lists items", async ({ page }) => {
    await expect(page).toHaveTitle(/Items/)
    await scrollToSeededItems(page)
  })

  // Searching happens in the header; the items page shows the full results
  const searchFor = async (page: Page, query: string) => {
    const search = page.getByRole("combobox", { name: "Items suchen" })
    await search.fill(query)
    await search.press("Enter")
    await expect(page).toHaveURL(`/items?q=${encodeURIComponent(query)}`)
  }

  test("searches items by name", async ({ page }) => {
    await searchFor(page, "Bohrmaschine")

    await expect(seededTestItems(page)).toHaveCount(0)
    await expect(
      page.getByRole("link", { name: "Bohrmaschine Makita" }),
    ).toBeVisible()
    await expect(
      page.getByText(/Ergebnis(se)? für „Bohrmaschine“/),
    ).toBeVisible()
  })

  test("searches items by manufacturer", async ({ page }) => {
    // "Thunder Laser" is only the manufacturer of the "Lasercutter"
    await searchFor(page, "Thunder")

    await expect(seededTestItems(page)).toHaveCount(0)
    await expect(page.getByRole("link", { name: "Lasercutter" })).toBeVisible()
  })

  test("goes back from the results to all items", async ({ page }) => {
    await searchFor(page, "Bohrmaschine")
    await expect(seededTestItems(page)).toHaveCount(0)

    await page
      .getByRole("banner")
      .getByRole("link", { name: "Items", exact: true })
      .click()

    await expect(page).toHaveURL("/items")
    await expect(page.getByText(/Ergebnis/)).toHaveCount(0)
    await scrollToSeededItems(page)
  })

  test("offers no own search or add button", async ({ page }) => {
    await scrollToSeededItems(page)

    // Both live in the header now
    await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0)
    await expect(page.getByRole("main").getByRole("combobox")).toHaveCount(0)
    await expect(
      page.getByRole("main").getByRole("link", { name: /Add Item/ }),
    ).toHaveCount(0)
  })

  test("opens an item from the list", async ({ page }) => {
    await scrollToSeededItems(page)
    const link = seededTestItems(page).first()
    // textContent also contains hidden placeholder text, so extract the name
    const name = (await link.textContent())?.match(/Test Item \d+/)?.[0]

    await link.click()

    await expect(page).toHaveURL(/\/i\/\d+$/)
    await expect(
      page.getByRole("heading", { level: 1, name: name ?? "", exact: true }),
    ).toBeVisible()
  })

  test("requires authentication to add items", async ({ page }) => {
    await page.goto("/items/add")

    await expect(
      page.getByRole("heading", { name: "Dafür musst du angemeldet sein." }),
    ).toBeVisible()
    await expect(
      page.getByRole("main").getByRole("link", { name: "Anmelden" }),
    ).toBeVisible()
  })
})
