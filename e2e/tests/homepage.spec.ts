import type { Page } from "@playwright/test"
import { eq } from "drizzle-orm"
import { ItemTable } from "../../src/drizzle/schema"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { PHONE } from "../fixtures/devices"
import { lendTo } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem, aMember } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// The home page as a starting point: search, what concerns the user now,
// and small ways to keep the inventory useful (UX-058)

const db = openDatabase()

const section = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true })

test.describe("Home page for visitors", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/")
  })

  test("says what the inventory is and what logging in allows", async ({
    page,
  }) => {
    await expect(page).toHaveTitle(/MSB Inventar/)
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Was gibt es im MakerSpace Bonn?",
      }),
    ).toBeVisible()
    const login = section(page, "Mitglied im MakerSpace?")
    await expect(login).toContainText("auszuleihen")
    await expect(login.getByRole("link", { name: "Anmelden" })).toBeVisible()
    // Only for members
    await expect(section(page, "Bei dir")).toHaveCount(0)
    await expect(section(page, "Kurz mithelfen")).toHaveCount(0)
    await expect(section(page, "Ausleihen verwalten")).toHaveCount(0)
    // The totals are gone
    await expect(page.getByText(/^Stand:/)).toHaveCount(0)
    await expect(page.getByText("Gesamte Items")).toHaveCount(0)
  })

  test("search comes first, without a second field in the header", async ({
    page,
  }) => {
    const name = uniqueName("Startsuche")
    await addItem(name)
    await expect(page.getByRole("banner").getByRole("combobox")).toHaveCount(0)

    const search = page.getByRole("main").getByRole("combobox", {
      name: "Items suchen",
    })
    await search.fill(name)
    await expect(page.getByRole("option", { name })).toBeVisible()
    await search.press("Enter")
    await expect(page).toHaveURL(/\/items\?q=/)
    // Other pages keep the search in the header
    await expect(page.getByRole("banner").getByRole("combobox")).toBeVisible()
  })

  test("shows the newest items with their photos", async ({ page }) => {
    const newest = section(page, "Neu im Space")
    await expect(newest.getByRole("listitem").first()).toBeVisible()
    await expect(
      newest.getByRole("list").getByRole("link").first(),
    ).toHaveAttribute("href", /^\/i\/\d+$/)
  })

  test("everyone sees what is missing and finds it in the list", async ({
    page,
  }) => {
    const name = uniqueName("Vermisst")
    const id = await addItem(name)
    await db
      .update(ItemTable)
      .set({ missingSince: new Date() })
      .where(eq(ItemTable.id, id))
    await page.reload()

    // Visitors see only what is missing; used-up items are for members
    const missing = section(page, "Fehlt")
    await expect(missing).toContainText("Sag es auf der Seite des Items")
    await missing.getByRole("link", { name: /^\d+ vermisst$/ }).click()
    await expect(page).toHaveURL(/q=ist%3Avermisst/)
    await expect(page.getByRole("link", { name }).first()).toBeVisible()
  })

  test("works at 375 px", async ({ page }) => {
    await page.setViewportSize(PHONE)
    await page.reload()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375)
    expect(await tooSmall(page, "main")).toEqual([])
  })
})

test.describe("Home page for members", () => {
  test("shows what the member has, overdue first, and gives it back", async ({
    page,
    context,
  }) => {
    const member = await aMember()
    const later = uniqueName("Später")
    const late = uniqueName("Überfällig")
    await lendTo(member.id, await addItem(later), 3)
    await lendTo(member.id, await addItem(late), -1)
    await loginWithToken(context, member.token)
    await page.goto("/")

    await expect(
      page.getByRole("heading", { level: 1, name: "Was suchst du?" }),
    ).toBeVisible()
    const withYou = section(page, "Bei dir")
    const rows = withYou.getByRole("listitem")
    await expect(rows).toHaveCount(2)
    await expect(rows.first()).toContainText(late)
    await expect(rows.last()).toContainText(later)

    await withYou.getByRole("button", { name: `${late} zurückgeben` }).click()
    await expect(rows).toHaveCount(1)
    await expect(rows.first()).toContainText(later)
  })

  test("a member without lendings sees no empty section", async ({
    page,
    context,
  }) => {
    const member = await aMember()
    await loginWithToken(context, member.token)
    await page.goto("/")
    await expect(
      page.getByRole("heading", { level: 1, name: "Was suchst du?" }),
    ).toBeVisible()
    await expect(section(page, "Bei dir")).toHaveCount(0)
    await expect(section(page, "Ausleihen verwalten")).toHaveCount(0)
  })

  test("offers small jobs that can be hidden for a week", async ({
    page,
    context,
  }) => {
    // At least one item without a photo
    await addItem(uniqueName("Ohne Foto"))
    const member = await aMember()
    await loginWithToken(context, member.token)
    await page.goto("/")

    const help = section(page, "Kurz mithelfen")
    await expect(help.getByRole("listitem").first()).toContainText(
      /Braucht (ein Foto|einen Ort)/,
    )
    await help
      .getByRole("button", { name: "Kurz mithelfen ausblenden" })
      .click()
    await expect(help).toHaveCount(0)
    await page.reload()
    await expect(
      page.getByRole("heading", { level: 1, name: "Was suchst du?" }),
    ).toBeVisible()
    await expect(section(page, "Kurz mithelfen")).toHaveCount(0)
    // Not even for a moment before the page script runs
    const served = await (await page.request.get("/")).text()
    expect(served.includes("Was suchst du?")).toBe(true)
    expect(served.includes("Kurz mithelfen")).toBe(false)
    const [hidden] = (await context.cookies()).filter(
      ({ name }) => name === "msb-home-help-hidden",
    )
    const days = ((hidden?.expires ?? 0) * 1000 - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(6.9)
    expect(days).toBeLessThanOrEqual(7)
  })

  test("lending admins see counts without names", async ({ page, context }) => {
    const borrower = await aMember()
    await lendTo(borrower.id, await addItem(uniqueName("Zu spät")), -2)
    const admin = await aMember({ canManageLendings: true })
    await loginWithToken(context, admin.token)
    await page.goto("/")

    const manage = section(page, "Ausleihen verwalten")
    await expect(manage.getByRole("definition").first()).toHaveText(/^[1-9]/)
    await expect(manage.getByText("überfällig")).toBeVisible()
    await expect(page.getByText(borrower.name)).toHaveCount(0)
    await manage.getByRole("link", { name: "Alle Ausleihen" }).click()
    await expect(
      page.getByRole("heading", { name: "Alle Ausleihen" }),
    ).toBeVisible()
  })
})
