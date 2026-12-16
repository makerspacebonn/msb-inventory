import path from "node:path"
import { fileURLToPath } from "node:url"
import type { Page } from "@playwright/test"
import {
  endLogin,
  expect,
  loginAsTestUser,
  startNewItem,
  TEST_USER,
  test,
} from "../fixtures/auth.fixture"
import { uniqueName } from "../fixtures/names"
import { seededItem, seededItemPage } from "../fixtures/records"

// UX-033: the login ends while a page is open

const photo = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../fixtures/photo-search.jpg",
)

const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Du bist nicht mehr angemeldet" })

/** What better-auth listens to when the user returns to the tab */
const returnToTab = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))

/** Through the dialog's second tab; the login service itself isn't there */
async function logInAgain(page: Page) {
  const opened = page.waitForEvent("popup")
  await dialog(page).getByRole("button", { name: "Anmelden" }).click()
  const tab = await opened
  await expect(tab.getByRole("heading", { name: "Anmelden" })).toBeVisible()
  const target = new URL(tab.url()).searchParams.get("redirect")
  expect(target).toBe("/login/done")

  await loginAsTestUser(page.context())
  const closed = tab.waitForEvent("close")
  // The tab may close before the page has finished loading
  await tab.goto(target ?? "", { waitUntil: "commit" })
  await closed
  await expect(dialog(page)).toHaveCount(0)
}

test.describe("When the login has ended", () => {
  test("a new item with its photo can be saved after logging in again", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Sitzung abgelaufen")
    await startNewItem(page, name)
    await page.getByLabel("Bild auswählen").setInputFiles(photo)
    const use = page
      .getByRole("dialog", { name: "Bild zuschneiden" })
      .getByRole("button", { name: "Nutzen" })
    await expect(use).toBeEnabled()
    await use.click()
    await expect(use).toHaveCount(0)

    await endLogin(page)
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await logInAgain(page)

    await expect(page).toHaveURL("/items/add")
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await expect(page).toHaveURL(/\/i\/\d+$/)
    await expect(
      page.getByRole("heading", { level: 1, name, exact: true }),
    ).toBeVisible()
    await expect(page.locator('main img[src^="/img/items/"]')).not.toHaveCount(
      0,
    )
  })

  test("a half-entered location is still there after logging in again", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Halb fertig")
    await page.goto("/locations")
    await page.getByRole("button", { name: "Neuer Ort" }).click()
    await page.getByLabel("Name", { exact: true }).fill(name)

    await endLogin(page)
    await page.getByRole("button", { name: "Anlegen" }).click()
    await logInAgain(page)

    await expect(page.getByLabel("Name", { exact: true })).toHaveValue(name)
    await page.getByRole("button", { name: "Anlegen" }).click()
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible()
  })

  test("the open page shows it as soon as the session expires", async ({
    authenticatedPage: page,
  }) => {
    await page.clock.install()
    // The seeded session lasts for weeks: let the browser think it's an hour
    await page.route("**/api/auth/get-session*", async (route) => {
      const response = await route.fetch()
      const body = await response.json()
      if (body) {
        const now = await page.evaluate(() => Date.now())
        body.session.expiresAt = new Date(now + 3600_000).toISOString()
      }
      await route.fulfill({ response, json: body })
    })
    await page.goto(await seededItemPage("Lötstation Weller"))
    await expect(page.getByRole("link", { name: "Bearbeiten" })).toBeVisible()

    await endLogin(page)
    await page.clock.runFor("30:00")
    await expect(dialog(page)).toHaveCount(0)
    await page.clock.runFor("31:00")
    await expect(dialog(page)).toBeVisible()
  })

  test("going on without it hides the editing options", async ({
    authenticatedPage: page,
  }) => {
    await page.goto(await seededItemPage("Lötstation Weller"))
    const edit = page.getByRole("link", { name: "Bearbeiten" })
    await expect(edit).toBeVisible()

    await endLogin(page)
    await returnToTab(page)
    // Not closed by accident, e.g. by someone who is typing
    await expect(dialog(page)).toBeFocused()
    await page.keyboard.press("Enter")
    await page.keyboard.press("Space")
    await page.keyboard.press("Escape")
    await expect(dialog(page)).toBeVisible()

    await page.getByRole("button", { name: "Ohne Anmeldung weiter" }).click()
    await expect(dialog(page)).toHaveCount(0)
    await expect(
      page.getByRole("heading", { level: 1, name: "Lötstation Weller" }),
    ).toBeVisible()
    await expect(edit).toHaveCount(0)
    // The normal login returns to this page, too
    await page
      .getByRole("banner")
      .getByRole("link", { name: "Anmelden" })
      .click()
    await expect(page).toHaveURL("/login?redirect=%2Fi%2F2")
  })

  test("going on without it leaves pages that need a login", async ({
    authenticatedPage: page,
  }) => {
    await page.goto(
      `/items/add?itemId=${await seededItem("Lötstation Weller")}`,
    )
    await expect(page.getByLabel("Name", { exact: true })).toBeVisible()
    // The form comes from the server, before the browser knows the session
    await expect(
      page.getByRole("banner").getByText(TEST_USER.name),
    ).toBeVisible()

    await endLogin(page)
    await returnToTab(page)
    await page.getByRole("button", { name: "Ohne Anmeldung weiter" }).click()

    await expect(
      page.getByRole("heading", { name: "Dafür musst du angemeldet sein." }),
    ).toBeVisible()
    await expect(page.getByLabel("Name", { exact: true })).toHaveCount(0)
    await expect(
      page.getByRole("main").getByRole("link", { name: "Anmelden" }),
    ).toHaveAttribute("href", "/login?redirect=%2Fitems%2Fadd%3FitemId%3D2")
  })

  test("a lost connection isn't mistaken for it", async ({
    authenticatedPage: page,
  }) => {
    await page.goto(await seededItemPage("Lötstation Weller"))
    const edit = page.getByRole("link", { name: "Bearbeiten" })
    await expect(edit).toBeVisible()

    await page.route("**/api/auth/get-session*", (route) => route.abort())
    const failed = page.waitForEvent("requestfailed", (request) =>
      request.url().includes("/api/auth/get-session"),
    )
    await returnToTab(page)
    await failed
    await expect(edit).toBeVisible()
    await expect(dialog(page)).toHaveCount(0)
  })
})
