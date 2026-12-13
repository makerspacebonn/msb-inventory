import type { Browser, Page } from "@playwright/test"
import { eq } from "drizzle-orm"
import { ItemTable, SettingsTable } from "../../src/drizzle/schema"
import { expect, loginAsTestUser, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { addItem } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"

// Admins decide whether visitors see where things are (PRIV-009). The
// setting is global: this file runs in a project of its own, one test at a
// time, and leaves it switched on

const db = openDatabase()

// Seeded: Werkstatt (1) › Werkbank 1 (10), which has a photo
const WORKBENCH = { id: 10, name: "Werkbank 1", photo: "e2e-werkbank-1.png" }

test.describe.configure({ mode: "serial" })

test.afterAll(async () => {
  await db.update(SettingsTable).set({ visitorsSeeLocations: true })
})

async function itemOnWorkbench(): Promise<{ id: number; name: string }> {
  const name = uniqueName("Am Ort")
  const id = await addItem(name)
  await db
    .update(ItemTable)
    .set({ locationId: WORKBENCH.id })
    .where(eq(ItemTable.id, id))
  return { id, name }
}

/** Switches the setting on the settings page, as an admin does */
async function switchVisitors(admin: Page, on: boolean) {
  await admin.goto("/settings")
  const box = admin.getByRole("checkbox", {
    name: "Besucher sehen, wo Dinge liegen",
  })
  await expect(box).toBeEnabled()
  if ((await box.isChecked()) !== on) await box.click()
  await expect(box).toBeChecked({ checked: on })
  await expect(box).toBeEnabled()
}

async function aVisitor(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  return context.newPage()
}

test("visitors see no locations once an admin switches them off", async ({
  adminPage: admin,
  browser,
}) => {
  const item = await itemOnWorkbench()
  await switchVisitors(admin, false)
  const visitor = await aVisitor(browser)

  // No way to the locations from the home page
  await visitor.goto("/")
  await expect(
    visitor.getByRole("heading", { name: "Was gibt es im MakerSpace Bonn?" }),
  ).toBeVisible()
  await expect(visitor.getByRole("link", { name: "Locations" })).toHaveCount(0)
  await expect(
    visitor.getByRole("link", { name: "Orte durchstöbern" }),
  ).toHaveCount(0)

  // The item page asks to log in instead of showing where it is
  await visitor.goto(`/i/${item.id}`)
  await expect(
    visitor.getByText("Wo es liegt, siehst du nach dem Anmelden"),
  ).toBeVisible()
  await expect(visitor.getByText(WORKBENCH.name)).toHaveCount(0)

  // Search results leave the location out
  await visitor.goto(`/items?q=${encodeURIComponent(item.name)}`)
  await expect(visitor.getByRole("link", { name: item.name })).toBeVisible()
  await expect(visitor.getByText(WORKBENCH.name)).toHaveCount(0)

  // A label's link leads to the login, not to the location
  await visitor.goto(`/l/${WORKBENCH.id}`)
  await expect(
    visitor.getByText("Wo Dinge liegen, siehst du nach dem Anmelden."),
  ).toBeVisible()
  await expect(
    visitor.getByRole("main").getByRole("link", { name: "Anmelden" }),
  ).toHaveAttribute("href", /\/login\?redirect=/)

  // Nor is the photo of a location sent
  const photo = await visitor.request.get(`/img/locations/${WORKBENCH.photo}`)
  expect(photo.status()).toBe(404)
  await visitor.context().close()
})

test("members always see locations", async ({ adminPage: admin, browser }) => {
  const item = await itemOnWorkbench()
  await switchVisitors(admin, false)
  const context = await browser.newContext()
  await loginAsTestUser(context)
  const member = await context.newPage()

  await member.goto(`/i/${item.id}`)
  await expect(member.getByText(WORKBENCH.name).first()).toBeVisible()
  const photo = await member.request.get(`/img/locations/${WORKBENCH.photo}`)
  expect(photo.status()).toBe(200)
  expect(photo.headers()["cache-control"]).toContain("private")
  await context.close()
})

test("switched on again, visitors see locations; the change is in the changelog", async ({
  adminPage: admin,
  browser,
}) => {
  const item = await itemOnWorkbench()
  await switchVisitors(admin, false)
  await switchVisitors(admin, true)
  const visitor = await aVisitor(browser)

  await visitor.goto(`/i/${item.id}`)
  await expect(visitor.getByText(WORKBENCH.name).first()).toBeVisible()
  await visitor.goto(`/l/${WORKBENCH.id}`)
  await expect(visitor.getByText(WORKBENCH.name).first()).toBeVisible()
  await visitor.context().close()

  await admin.goto("/changelog")
  await expect(
    admin.getByRole("main").getByText("Einstellungen").first(),
  ).toBeVisible()
})

test("only admins reach the settings", async ({ authenticatedPage: page }) => {
  await page.goto("/settings")
  await expect(
    page.getByRole("checkbox", { name: "Besucher sehen, wo Dinge liegen" }),
  ).toHaveCount(0)
})
