import type { Page } from "@playwright/test"
import { eq } from "drizzle-orm"
import { ItemTable } from "../../src/drizzle/schema"
import { openMenu } from "../fixtures/app"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { PHONE } from "../fixtures/devices"
import {
  bonnDay,
  choosable,
  dayCell,
  lendTo,
  lentNotice,
} from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem, aMember } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Lending admins keep track of everything lent out (LEND-003)

const db = openDatabase()

const overview = (page: Page) => page.getByRole("main").getByRole("list")
const row = (page: Page, name: string) =>
  overview(page).getByRole("listitem").filter({ hasText: name })

test.describe("Lending admins", () => {
  test("an admin gives a member the right; they see all lendings and who has them", async ({
    adminPage: admin,
    browser,
  }) => {
    const member = await aMember()
    const borrower = await aMember()
    const late = uniqueName("Spät")
    const soon = uniqueName("Bald")
    await lendTo(borrower.id, await addItem(late), -1)
    await lendTo(borrower.id, await addItem(soon), 3)

    // Without the right, the member is refused
    const context = await browser.newContext()
    await loginWithToken(context, member.token)
    const page = await context.newPage()
    await page.goto("/lendings/all")
    await expect(
      page.getByText("Dafür brauchst du das Recht, Ausleihen zu verwalten."),
    ).toBeVisible()

    await admin.goto("/users")
    await admin.getByRole("link", { name: member.name }).click()
    await admin
      .getByRole("checkbox", { name: "Darf Ausleihen verwalten" })
      .check()
    await expect(
      admin.getByText("Darf jetzt Ausleihen verwalten"),
    ).toBeVisible()

    await page.goto("/")
    await openMenu(page)
    await page.getByRole("link", { name: "Alle Ausleihen" }).click()
    await expect(
      page.getByRole("heading", { name: "Alle Ausleihen" }),
    ).toBeVisible()
    await expect(row(page, late)).toContainText("Sollte seit")
    await expect(row(page, late)).toContainText(`Bei ${borrower.name}`)
    await expect(
      row(page, late).getByRole("link", { name: borrower.email }),
    ).toHaveAttribute("href", `mailto:${borrower.email}`)
    await expect(row(page, soon)).toContainText("Zurück bis")
    // The overdue one comes first
    const names = await overview(page).getByRole("listitem").allTextContents()
    const at = (name: string) => names.findIndex((text) => text.includes(name))
    expect(at(late)).toBeLessThan(at(soon))

    // Taken away again, the page is closed to them
    await admin
      .getByRole("checkbox", { name: "Darf Ausleihen verwalten" })
      .uncheck()
    await expect(
      admin.getByText("Darf keine Ausleihen mehr verwalten"),
    ).toBeVisible()
    await page.reload()
    await expect(
      page.getByText("Dafür brauchst du das Recht, Ausleihen zu verwalten."),
    ).toBeVisible()
    await context.close()
  })

  test("only lending admins see on the item page who has it", async ({
    adminPage: admin,
    browser,
  }) => {
    const borrower = await aMember()
    const name = uniqueName("Bohrer")
    const itemId = await addItem(name)
    await lendTo(borrower.id, itemId, 2)

    // Another member sees that it's away, not who has it
    const member = await aMember()
    const context = await browser.newContext()
    await loginWithToken(context, member.token)
    const page = await context.newPage()
    await page.goto(`/i/${itemId}`)
    await expect(lentNotice(page)).toBeVisible()
    await expect(lentNotice(page)).not.toContainText(borrower.name)
    await context.close()

    await admin.goto(`/i/${itemId}`)
    await expect(lentNotice(admin)).toContainText(`Bei ${borrower.name}`)
    await expect(lentNotice(admin)).toContainText(borrower.email)
  })

  test("a lending admin lets a lending run longer than the item allows", async ({
    adminPage: admin,
  }) => {
    const borrower = await aMember()
    const name = uniqueName("Zelt")
    const itemId = await addItem(name)
    await db
      .update(ItemTable)
      .set({ maxLendingDays: 2 })
      .where(eq(ItemTable.id, itemId))
    await lendTo(borrower.id, itemId, 1)

    await admin.goto("/lendings/all")
    await row(admin, name)
      .getByRole("button", { name: `Rückgabe von ${name} ändern` })
      .click()
    const dialog = admin.getByRole("dialog", { name: "Rückgabe ändern" })
    const later = bonnDay(10)
    expect(await choosable(dialog, later)).toBe(true)
    await dayCell(dialog, later).getByRole("button").click()
    await dialog.getByLabel("Uhrzeit").fill("18:00")
    await dialog.getByRole("button", { name: "Speichern" }).click()
    await expect(dialog).toBeHidden()

    const [day, month, year] = [
      later.slice(8),
      later.slice(5, 7),
      later.slice(0, 4),
    ]
    await expect(row(admin, name)).toContainText(
      `Zurück bis ${day}.${month}.${year}, 18:00 Uhr`,
    )
  })

  test("fits a phone (375 px)", async ({ adminPage: admin }) => {
    const borrower = await aMember()
    const name = uniqueName(
      "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz",
    )
    await lendTo(borrower.id, await addItem(name), -2)
    await admin.setViewportSize(PHONE)
    await admin.goto("/lendings/all")
    await expect(row(admin, name)).toBeVisible()
    expect(await tooSmall(admin)).toEqual([])

    await row(admin, name)
      .getByRole("button", { name: /ändern/ })
      .click()
    const dialog = admin.getByRole("dialog", { name: "Rückgabe ändern" })
    await expect(dialog).toBeVisible()
    expect(await tooSmall(admin)).toEqual([])
  })
})
