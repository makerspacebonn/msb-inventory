import { openMenu, searchQuery } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { PHONE } from "../fixtures/devices"
import { seededItemPage } from "../fixtures/records"

test.describe("Header: add item", () => {
  test("is an icon button for logged-in users", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/")

    const addItem = page
      .getByRole("banner")
      .getByRole("link", { name: "Item hinzufügen" })
    await expect(addItem).toBeVisible()
    // Icon only: the name comes from the label, not from visible text
    await expect(addItem).toHaveText("")
  })

  test("isn't shown to visitors", async ({ page }) => {
    await page.goto("/")

    const banner = page.getByRole("banner")
    await expect(banner.getByRole("link", { name: "Anmelden" })).toBeVisible()
    await expect(
      banner.getByRole("link", { name: "Item hinzufügen" }),
    ).toHaveCount(0)
  })
})

test.describe("Header: menu", () => {
  test("holds the rarely used pages instead of the header", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/")
    const banner = page.getByRole("banner")
    await expect(banner.getByRole("link", { name: "Items" })).toBeVisible()
    await expect(banner.getByRole("link", { name: "Changelog" })).toHaveCount(0)
    await expect(banner.getByRole("link", { name: "Drucker" })).toHaveCount(0)

    const menu = await openMenu(page)

    await expect(menu.getByRole("link", { name: "Changelog" })).toBeVisible()
    await expect(menu.getByRole("link", { name: "Drucker" })).toBeVisible()
    // Backup is for admins only
    await expect(menu.getByRole("link", { name: "Backup" })).toHaveCount(0)

    await menu.getByRole("link", { name: "Changelog" }).click()
    await expect(page).toHaveURL(/\/changelog(\?|$)/)
    await expect(menu).toBeHidden()
  })

  test("offers the backup to admins", async ({ adminPage: page }) => {
    await page.goto("/")

    const menu = await openMenu(page)

    await expect(
      menu.getByRole("link", {
        name: "Backup",
      }),
    ).toBeVisible()
  })

  test("only offers pages visitors may open", async ({ page }) => {
    await page.goto("/")

    const menu = await openMenu(page)

    await expect(menu.getByRole("link", { name: "Changelog" })).toBeVisible()
    await expect(menu.getByRole("link", { name: "Drucker" })).toHaveCount(0)
    await expect(menu.getByRole("link", { name: "Backup" })).toHaveCount(0)

    // The statistics are public
    await menu.getByRole("link", { name: "Statistik" }).click()
    await expect(page).toHaveURL(/\/stats\?days=30/)
    await expect(page.getByRole("heading", { name: "Aktivität" })).toBeVisible()
    await expect(menu).toBeHidden()
  })

  test.describe("on a phone", () => {
    test.use({ viewport: PHONE })

    test("holds the main pages and the login", async ({ page }) => {
      await page.goto("/")
      await expect(
        page.getByRole("banner").getByRole("link", { name: "Items" }),
      ).toBeHidden()

      const menu = await openMenu(page)

      await expect(menu.getByRole("link", { name: "Items" })).toBeVisible()
      await expect(menu.getByRole("link", { name: "Locations" })).toBeVisible()
      await expect(menu.getByRole("link", { name: "Anmelden" })).toBeVisible()
    })
  })
})

test.describe("Header: search", () => {
  test("shows results while typing", async ({ page }) => {
    await page.goto("/")

    await page.getByRole("combobox", { name: "Items suchen" }).fill("Makita")

    const results = page.getByRole("listbox", { name: "Suchergebnisse" })
    await results.getByRole("option", { name: /Bohrmaschine Makita/ }).click()

    await expect(page).toHaveURL(await seededItemPage("Bohrmaschine Makita"))
    await expect(
      page.getByRole("heading", { level: 1, name: "Bohrmaschine Makita" }),
    ).toBeVisible()
    // The search is cleared after opening a result
    await expect(
      page.getByRole("combobox", { name: "Items suchen" }),
    ).toHaveValue("")
  })

  test("opens the full results", async ({ page }) => {
    await page.goto("/locations")

    await page.getByRole("combobox", { name: "Items suchen" }).fill("Makita")
    await page.getByRole("link", { name: /Ergebnisse? anzeigen$/ }).click()

    await expect(page).toHaveURL("/items?q=Makita")
  })

  test("opens the full results with Enter", async ({ page }) => {
    await page.goto("/locations")

    const search = page.getByRole("combobox", { name: "Items suchen" })
    await search.fill("Makita")
    await search.press("Enter")

    await expect(page).toHaveURL("/items?q=Makita")
  })

  test("keeps the search and its filters on the results page (UX-070)", async ({
    page,
  }) => {
    await page.goto(`/items?q=${encodeURIComponent("ohne:ort Makita")}`)
    const search = page.getByRole("combobox", { name: "Items suchen" })
    await expect(search).toHaveValue("Makita")

    await search.fill("Bosch")
    await search.press("Enter")

    await searchQuery(page).toBe("ohne:ort Bosch")
    await expect(search).toHaveValue("Bosch")
    // The keyboard closes on a phone, so the results can be seen
    await expect(search).not.toBeFocused()

    // Elsewhere the field is empty again, and a search starts without filters
    await page.goto("/locations")
    await expect(search).toHaveValue("")
    await search.fill("Makita")
    await search.press("Enter")
    await expect(page).toHaveURL("/items?q=Makita")
  })

  test("empties the field with its clear button while the results are open", async ({
    page,
  }) => {
    await page.goto(`/items?q=${encodeURIComponent("ohne:ort Makita")}`)
    const search = page.getByRole("combobox", { name: "Items suchen" })
    await expect(search).toHaveValue("Makita")
    const clear = page.getByRole("button", { name: "Suche leeren" })
    await expect(clear).toHaveCount(0)

    await search.fill("Bosch")
    await clear.click()

    await expect(search).toHaveValue("")
    await expect(search).toBeFocused()
    await expect(
      page.getByRole("button", { name: "Suche leeren" }),
    ).toHaveCount(0)
  })

  test("says when nothing was found", async ({ page }) => {
    await page.goto("/")

    await page
      .getByRole("combobox", { name: "Items suchen" })
      .fill("xyzkeintreffer")

    await expect(page.getByText("Keine Items gefunden")).toBeVisible()
  })

  test("closes the results with Escape", async ({ page }) => {
    await page.goto("/")

    const search = page.getByRole("combobox", { name: "Items suchen" })
    await search.fill("Makita")
    const results = page.getByRole("listbox", { name: "Suchergebnisse" })
    await expect(results).toBeVisible()

    await search.press("Escape")

    await expect(results).toHaveCount(0)
  })

  test.describe("on a phone", () => {
    test.use({ viewport: PHONE })

    test("is usable", async ({ page }) => {
      await page.goto("/")

      await page.getByRole("combobox", { name: "Items suchen" }).fill("Makita")

      await expect(
        page
          .getByRole("listbox", { name: "Suchergebnisse" })
          .getByRole("option", { name: /Bohrmaschine Makita/ }),
      ).toBeVisible()
    })
  })
})

test.describe("Header: sticky", () => {
  test.use({ viewport: PHONE })

  test("stays at the top while scrolling a long page", async ({ page }) => {
    await page.goto("/items")
    await expect(
      page.getByRole("combobox", { name: "Items suchen" }),
    ).toBeVisible()

    // The page must really have scrolled, or the check below proves nothing.
    // Repeated, as the router may reset the scroll position while loading
    await expect
      .poll(() =>
        page.evaluate(() => {
          window.scrollTo(0, document.body.scrollHeight)
          return window.scrollY
        }),
      )
      .toBeGreaterThan(300)

    await expect(page.getByRole("banner")).toBeInViewport()
    await expect(
      page.getByRole("combobox", { name: "Items suchen" }),
    ).toBeInViewport()
    const box = await page.getByRole("banner").boundingBox()
    expect(box?.y).toBe(0)
  })
})

test.describe("Footer", () => {
  test("shows the version instead of the logo", async ({ page }) => {
    await page.goto("/")

    await expect(page.getByRole("contentinfo")).toContainText(/v\d+\.\d+\.\d+/)
    await expect(page.getByRole("banner")).not.toContainText(/v\d+\.\d+\.\d+/)
  })
})
