import { eq } from "drizzle-orm"
import { ItemTable, LendingTable } from "../../src/drizzle/schema"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { PHONE } from "../fixtures/devices"
import {
  bonnDay,
  choosable,
  dayCell,
  lentNotice,
  openLendDialog,
} from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem, aMember } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Lending to external parties without an account (LEND-005)

const db = openDatabase()

test.describe("Lending to external parties", () => {
  test("a lending admin lends to an external party and takes it back", async ({
    adminPage: admin,
    browser,
  }) => {
    const item = uniqueName("Lötstation")
    const itemId = await addItem(item)
    // The item's rules apply to them too
    await db
      .update(ItemTable)
      .set({ maxLendingDays: 2 })
      .where(eq(ItemTable.id, itemId))
    const borrower = uniqueName("Repair Café")
    const contact = `${itemId}@repaircafe.example`

    await admin.goto(`/i/${itemId}`)
    const dialog = await openLendDialog(admin)
    await dialog.getByRole("button", { name: "Für Externe" }).click()
    await dialog.getByLabel("Name").fill(borrower)
    await dialog.getByLabel("Telefon oder E-Mail").fill(contact)
    expect(await choosable(dialog, bonnDay(3))).toBe(false)
    await dayCell(dialog, bonnDay(2)).getByRole("button").click()
    await dialog.getByLabel("Die Person bringt es bis dahin zurück").check()
    await dialog.getByRole("button", { name: "Ausleihen" }).click()
    await expect(dialog).toBeHidden()

    await expect(lentNotice(admin)).toContainText(`Bei ${borrower} (extern)`)
    await expect(
      lentNotice(admin).getByRole("link", { name: contact }),
    ).toHaveAttribute("href", `mailto:${contact}`)
    await admin.goto("/lendings/all")
    await expect(
      admin.getByRole("main").getByRole("listitem").filter({ hasText: item }),
    ).toContainText(`${borrower} (extern)`)

    // Members see that it's away, not with whom
    const member = await aMember()
    const context = await browser.newContext()
    await loginWithToken(context, member.token)
    const page = await context.newPage()
    await page.goto(`/i/${itemId}`)
    await expect(lentNotice(page)).toBeVisible()
    await expect(lentNotice(page)).not.toContainText(borrower)
    await expect(
      lentNotice(page).getByRole("button", { name: "Zurückgenommen" }),
    ).toHaveCount(0)
    await context.close()

    await admin.goto(`/i/${itemId}`)
    await lentNotice(admin)
      .getByRole("button", { name: "Zurückgenommen" })
      .click()
    await expect(lentNotice(admin)).toHaveCount(0)
  })

  test("members borrow only for themselves", async ({
    authenticatedPage: page,
  }) => {
    await page.goto(`/i/${await addItem(uniqueName("Multimeter"))}`)
    const dialog = await openLendDialog(page)
    await expect(
      dialog.getByRole("button", { name: "Für Externe" }),
    ).toHaveCount(0)
    await expect(
      dialog.getByText("Ich bringe es bis dahin zurück"),
    ).toBeVisible()
  })
  test("fits a phone (375 px)", async ({ adminPage: admin }) => {
    await admin.setViewportSize(PHONE)
    await admin.goto(`/i/${await addItem(uniqueName("Lötkolben"))}`)
    const dialog = await openLendDialog(admin)
    await dialog.getByRole("button", { name: "Für Externe" }).click()
    await expect(dialog.getByLabel("Name")).toBeVisible()
    expect(await tooSmall(admin)).toEqual([])
  })

  test("a visitor isn't taken for the external borrower", async ({
    browser,
  }) => {
    const itemId = await addItem(uniqueName("Zelt"))
    const day = 86_400_000
    const external = {
      itemId,
      externalName: uniqueName("Pfadfinder"),
      externalContact: "zelt@pfadfinder.example",
    }
    await db.insert(LendingTable).values([
      {
        ...external,
        startedAt: new Date(Date.now() - day),
        dueAt: new Date(Date.now() + day),
      },
      {
        ...external,
        startedAt: new Date(Date.now() + 3 * day),
        dueAt: new Date(Date.now() + 5 * day),
      },
    ])

    const visitor = await (await browser.newContext()).newPage()
    await visitor.goto(`/i/${itemId}`)
    const announced = visitor.getByRole("region", { name: "Angekündigt" })
    await expect(announced).toBeVisible()
    await expect(lentNotice(visitor)).toBeVisible()
    for (const part of [announced, lentNotice(visitor)]) {
      await expect(part).not.toContainText("(du)")
      await expect(part).not.toContainText("Du hast es")
      await expect(part.getByRole("button")).toHaveCount(0)
    }
  })
})
