import type { Page } from "@playwright/test"
import { createItemInApp } from "../fixtures/app"
import { expect, TEST_USER, test } from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"

// Other tests change data in parallel, so the checks compare totals before
// and after with "at least", never exact numbers. Searches are counted in
// search-counting.spec.ts, which runs on its own

async function total(page: Page, label: string) {
  const tile = page
    .getByRole("list", { name: /^Summen der letzten/ })
    .getByRole("listitem")
    .filter({ has: page.getByText(label, { exact: true }) })
  const text = await tile.locator("div").nth(1).textContent()
  return Number(text?.replace(/\./g, ""))
}

/** Waits for the request the item page sends to count a view */
const viewRequest = (page: Page) =>
  page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().includes("/_serverFn/"),
  )

/** The views of an item in the "most viewed" list on the front page */
async function viewsOf(page: Page, name: string) {
  await page.goto("/most-viewed?period=7")
  const list = page.getByRole("list", { name: "Meistgesehen (7 Tage)" })
  // The list is there (the seed has views), so a missing entry means none
  await expect(list).toBeVisible()
  const entry = list
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name }) })
  if ((await entry.count()) === 0) return 0
  // The line with the count only: the name may end in digits too
  const views = await entry.getByText(/^\d+ Aufrufe?$/).textContent()
  return Number(views?.match(/^\d+/)?.[0])
}

test.describe("Activity statistics", () => {
  test("counts an added item, also for the person who added it", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/stats?days=7")
    const before = await total(page, "Hinzugefügt")

    await createItemInApp(page, uniqueName("Stats"))

    await page.goto("/stats?days=7")
    expect(await total(page, "Hinzugefügt")).toBeGreaterThanOrEqual(before + 1)

    const people = page.getByRole("table", {
      name: "Änderungen pro Person in den letzten 7 Tagen",
    })
    const row = people.getByRole("row", { name: new RegExp(TEST_USER.name) })
    await expect(row).toBeVisible()
  })

  test("switches the period and shows each day in the table", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/stats")
    const period = page.getByRole("navigation", { name: "Zeitraum" })
    await expect(period.getByRole("link", { name: "30 Tage" })).toHaveAttribute(
      "aria-current",
      "page",
    )

    await period.getByRole("link", { name: "7 Tage" }).click()
    await expect(page).toHaveURL(/days=7/)

    const chart = page.getByRole("figure", { name: "Änderungen pro Tag" })
    await chart.getByText("Als Tabelle anzeigen").click()
    const table = chart.getByRole("table", { name: "Änderungen pro Tag" })
    // A header row and one row per day
    await expect(table.getByRole("row")).toHaveCount(8)
  })

  test("lets the keyboard step through the days", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/stats?days=7")
    const slider = page.getByRole("slider", {
      name: "Änderungen pro Tag, Tag wählen",
    })

    await slider.focus()
    // Starts at today, with all three values of the day
    await expect(slider).toHaveAttribute("aria-valuenow", "6")
    await expect(slider).toHaveAttribute(
      "aria-valuetext",
      /\d+ Hinzugefügt, \d+ Geändert, \d+ Gelöscht$/,
    )

    await slider.press("ArrowLeft")
    await expect(slider).toHaveAttribute("aria-valuenow", "5")
    await slider.press("Home")
    await expect(slider).toHaveAttribute("aria-valuenow", "0")
  })

  test("hides and shows lines from the legend, one always stays", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/stats?days=7")
    const chart = page.getByRole("figure", { name: "Änderungen pro Tag" })
    const slider = chart.getByRole("slider")
    const line = (name: string) => chart.getByRole("button", { name })

    await line("Geändert").click()
    await expect(line("Geändert")).toHaveAttribute("aria-pressed", "false")
    await expect(slider).toHaveAttribute(
      "aria-valuetext",
      /\d+ Hinzugefügt, \d+ Gelöscht$/,
    )

    await line("Gelöscht").click()
    // The last visible line can't be hidden
    await expect(line("Hinzugefügt")).toBeDisabled()

    await line("Geändert").click()
    await expect(line("Geändert")).toHaveAttribute("aria-pressed", "true")
    await expect(line("Hinzugefügt")).toBeEnabled()
    await expect(slider).toHaveAttribute(
      "aria-valuetext",
      /\d+ Hinzugefügt, \d+ Geändert$/,
    )
  })

  test("shows visitors the activity, but not who did what", async ({
    page,
  }) => {
    await page.goto("/stats?days=7")
    await expect(page.getByRole("heading", { name: "Aktivität" })).toBeVisible()
    await expect(
      page.getByRole("figure", { name: "Änderungen pro Tag" }),
    ).toBeVisible()
    // The totals have loaded, so the missing table means something
    expect(Number.isNaN(await total(page, "Hinzugefügt"))).toBe(false)
    await expect(
      page.getByRole("heading", { name: "Änderungen pro Person" }),
    ).toHaveCount(0)
    await expect(page.getByText(TEST_USER.name)).toHaveCount(0)
  })

  test("shows logged-in users who did what", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/stats?days=7")
    await expect(
      page.getByRole("heading", { name: "Änderungen pro Person" }),
    ).toBeVisible()
  })

  test("counts each person's views of an item once per hour", async ({
    authenticatedPage: page,
    browser,
  }) => {
    // A whole story in one test: on CI's slower machines it needs more
    // than the usual 10 s
    test.setTimeout(20_000)
    // A new item, so all of its views happen in this test
    const name = uniqueName("Viewed")
    await createItemInApp(page, name)
    const itemUrl = page.url()

    // The creator opened it once; reloading doesn't add views
    for (let i = 0; i < 10; i++) {
      const counted = viewRequest(page)
      await page.reload()
      await counted
    }

    // Four visitors, told apart by their browser, each look twice
    for (let i = 1; i <= 4; i++) {
      const visitor = await browser.newContext({
        userAgent: `E2E Visitor ${i} ${Date.now()}`,
      })
      const visitorPage = await visitor.newPage()
      for (let visit = 0; visit < 2; visit++) {
        const counted = viewRequest(visitorPage)
        await visitorPage.goto(itemUrl)
        await expect(
          visitorPage.getByRole("heading", { level: 1, name, exact: true }),
        ).toBeVisible()
        await counted
      }
      await visitor.close()
    }

    // Seeded items get at most a few distinct viewers from other tests, so
    // five puts this item into the top five
    // Reached from the home page, for the last 7 days and for all time
    await page.goto("/")
    await page
      .getByRole("navigation", { name: "Mehr" })
      .getByRole("link", { name: "Meistgesehen" })
      .click()
    await expect(
      page.getByRole("heading", { level: 1, name: "Meistgesehen" }),
    ).toBeVisible()
    const period = page.getByRole("navigation", { name: "Zeitraum" })
    await expect(period.getByRole("link", { name: "7 Tage" })).toHaveAttribute(
      "aria-current",
      "page",
    )
    const entryIn = (label: string) =>
      page
        .getByRole("list", { name: `Meistgesehen (${label})` })
        .getByRole("listitem")
        .filter({ has: page.getByRole("link", { name }) })
    await expect(entryIn("7 Tage")).toContainText("5 Aufrufe")

    await period.getByRole("link", { name: "Gesamt" }).click()
    await expect(page).toHaveURL(/period=all/)
    await expect(entryIn("Gesamt")).toContainText("5 Aufrufe")
  })

  test("shows item views over time", async ({ authenticatedPage: page }) => {
    await page.goto("/stats?days=7")
    const before = await total(page, "Aufrufe")
    expect(Number.isNaN(before)).toBe(false)

    // A new item, so its view is a new one for this person
    await createItemInApp(page, uniqueName("Seen"))
    const counted = viewRequest(page)
    await page.reload()
    await counted

    await page.goto("/stats?days=7")
    expect(await total(page, "Aufrufe")).toBeGreaterThanOrEqual(before + 1)
    const chart = page.getByRole("figure", { name: "Aufrufe pro Tag" })
    await chart.getByText("Als Tabelle anzeigen").click()
    // A header row and one row per day
    await expect(
      chart.getByRole("table", { name: "Aufrufe pro Tag" }).getByRole("row"),
    ).toHaveCount(8)
  })

  test("doesn't count views of crawlers", async ({
    authenticatedPage: page,
    browser,
    request,
  }) => {
    const name = uniqueName("Crawled")
    await createItemInApp(page, name)
    const itemUrl = page.url()
    // Opening it after creating is the creator's one view. Navigating away
    // right after could cancel that request, so wait for one to complete
    // (a reload by the same viewer doesn't add a view)
    const counted = viewRequest(page)
    await page.reload()
    await counted
    await expect.poll(() => viewsOf(page, name)).toBe(1)

    // A crawler that only loads the page, and one that runs it in a browser
    for (let i = 0; i < 3; i++) {
      const response = await request.get(itemUrl, {
        headers: { "User-Agent": `E2E Fetcher ${i}` },
      })
      expect(response.ok()).toBe(true)
    }
    const crawler = await browser.newContext({
      userAgent:
        "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    })
    const crawlerPage = await crawler.newPage()
    const sent = viewRequest(crawlerPage)
    await crawlerPage.goto(itemUrl)
    await expect(
      crawlerPage.getByRole("heading", { level: 1, name, exact: true }),
    ).toBeVisible()
    await sent
    await crawler.close()

    expect(await viewsOf(page, name)).toBe(1)
  })

  test("keeps crawlers away from search results", async ({ request }) => {
    const robots = await request.get("/robots.txt")
    expect(robots.ok()).toBe(true)
    expect(await robots.text()).toContain("Disallow: /items?q=")
  })
})
