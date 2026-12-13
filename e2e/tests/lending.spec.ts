import type { Locator, Page } from "@playwright/test"
import { eq } from "drizzle-orm"
import { ItemTable, LendingTable, UserTable } from "../../src/drizzle/schema"
import {
  expect,
  loginAsLabelUser,
  TEST_USER,
  test,
} from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { chooseMore } from "../fixtures/itemPage"
import { uniqueName } from "../fixtures/names"
import { tooSmall } from "../fixtures/sizes"

// Borrowing and returning an item (LEND-001)

const db = openDatabase()

async function addItem(name: string): Promise<number> {
  const [item] = await db
    .insert(ItemTable)
    .values({ name })
    .returning({ id: ItemTable.id })
  return item.id
}

async function testUserId(): Promise<string> {
  const [user] = await db
    .select({ id: UserTable.id })
    .from(UserTable)
    .where(eq(UserTable.email, TEST_USER.email))
  return user.id
}

/** A day in Bonn, some days from today, as the calendar names it */
function bonnDay(offset: number): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
    new Date(Date.now() + offset * 86_400_000),
  )
}

/** A day of the borrow dialog's calendar, in the month shown */
const dayCell = (dialog: Locator, day: string) =>
  dialog.locator(`[data-day="${day}"]:not([data-outside])`)

/**
 * Whether the calendar lets you choose a day: going to its month, if the
 * calendar can go there, and finding its button enabled
 */
async function choosable(dialog: Locator, day: string): Promise<boolean> {
  const shown = await dialog.locator("[data-day]:not([data-outside])").first()
  const month = (await shown.getAttribute("data-day"))?.slice(0, 7) ?? ""
  const step =
    day.slice(0, 7) > month ? "Zum nächsten Monat" : "Zum vorherigen Monat"
  const go = dialog.getByRole("button", { name: step })
  for (let tries = 0; (await dayCell(dialog, day).count()) === 0; tries++) {
    if (tries > 1 || (await go.getAttribute("aria-disabled")) === "true") {
      return false
    }
    await go.click()
  }
  return dayCell(dialog, day).getByRole("button").isEnabled()
}

const lentNotice = (page: Page) =>
  page.getByRole("region", { name: "Ausgeliehen" })

async function moreEntries(page: Page) {
  await page.getByRole("button", { name: "Mehr", exact: true }).click()
  const menu = page.getByRole("dialog", { name: "Mehr" })
  await expect(menu).toBeVisible()
  const entries = await menu.getByRole("button").allTextContents()
  await page.keyboard.press("Escape")
  return entries
}

test.describe("Lending", () => {
  test("a member borrows an item, others see it's away, and it comes back", async ({
    authenticatedPage: page,
    browser,
  }) => {
    const name = uniqueName("Akkuschrauber")
    const itemId = await addItem(name)
    await page.goto(`/i/${itemId}`)
    await expect(lentNotice(page)).toHaveCount(0)

    await chooseMore(page, "Ausleihen")
    const dialog = page.getByRole("dialog", { name: "Ausleihen" })
    await expect(dialog).toContainText(name)
    // A week, to the end of that day, is set already; the borrower has to
    // confirm it
    await expect(dialog.getByLabel("Uhrzeit")).toHaveValue("23:59")
    await expect(dayCell(dialog, bonnDay(7))).toHaveAttribute(
      "aria-selected",
      "true",
    )
    const lend = dialog.getByRole("button", { name: "Ausleihen" })
    await expect(lend).toBeDisabled()
    await dialog.getByLabel("Ich bringe es bis dahin zurück").check()
    await lend.click()
    await expect(dialog).toBeHidden()

    await expect(lentNotice(page)).toContainText("Du hast es ausgeliehen, bis")
    await expect(lentNotice(page)).toContainText("23:59 Uhr")
    expect(await moreEntries(page)).not.toContain("Ausleihen")

    // Another member sees until when, not who has it, and can't borrow it
    const other = await browser.newContext()
    await loginAsLabelUser(other, 4)
    const otherPage = await other.newPage()
    await otherPage.goto(`/i/${itemId}`)
    await expect(lentNotice(otherPage)).toContainText(/^Ausgeliehen\s*Bis /)
    await expect(lentNotice(otherPage)).not.toContainText(TEST_USER.name)
    await expect(
      lentNotice(otherPage).getByRole("button", { name: "Zurückgeben" }),
    ).toHaveCount(0)
    expect(await moreEntries(otherPage)).not.toContain("Ausleihen")
    await other.close()

    // Visitors see it too
    const visitor = await browser.newPage()
    await visitor.goto(new URL(`/i/${itemId}`, page.url()).href)
    await expect(lentNotice(visitor)).toBeVisible()
    await visitor.close()

    // The overview lists it, and gives it back
    await page.goto("/lendings")
    const row = page.getByRole("main").getByRole("listitem").filter({
      hasText: name,
    })
    await expect(row).toContainText("Zurück bis")
    await row.getByRole("button", { name: `${name} zurückgeben` }).click()
    await expect(row).toHaveCount(0)
    await page.goto(`/i/${itemId}`)
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible()
    await expect(lentNotice(page)).toHaveCount(0)
  })

  test("an item is with one borrower at a time", async () => {
    const itemId = await addItem(uniqueName("Einmal"))
    const userId = await testUserId()
    const dueAt = new Date(Date.now() + 86_400_000)
    await db.insert(LendingTable).values({ itemId, userId, dueAt })
    await expect(
      db.insert(LendingTable).values({ itemId, userId, dueAt }),
    ).rejects.toThrow()
  })

  test("an overdue lending says so, and the item page gives it back", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Überfällig")
    const itemId = await addItem(name)
    await db.insert(LendingTable).values({
      itemId,
      userId: await testUserId(),
      startedAt: new Date(Date.now() - 3 * 86_400_000),
      dueAt: new Date(Date.now() - 86_400_000),
    })

    await page.goto("/lendings")
    await expect(
      page.getByRole("main").getByRole("listitem").filter({ hasText: name }),
    ).toContainText("Sollte seit")

    await page.goto(`/i/${itemId}`)
    await expect(lentNotice(page)).toContainText("Es sollte seit")
    await lentNotice(page).getByRole("button", { name: "Zurückgeben" }).click()
    await expect(lentNotice(page)).toHaveCount(0)
  })

  test("fits a phone (375 px)", async ({ authenticatedPage: page }) => {
    await page.setViewportSize({ width: 375, height: 812 })
    // A long word of its own: the sizes test's would make its new items
    // look like this one
    const name = uniqueName(
      "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz",
    )
    const itemId = await addItem(name)
    await page.goto(`/i/${itemId}`)
    await chooseMore(page, "Ausleihen")
    const dialog = page.getByRole("dialog", { name: "Ausleihen" })
    await expect(dialog).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await page.screenshot({ path: "e2e/test-results/lend-dialog.png" })
    await dialog.getByLabel("Ich bringe es bis dahin zurück").check()
    await dialog.getByRole("button", { name: "Ausleihen" }).click()
    await expect(lentNotice(page)).toBeVisible()
    // Without the thank-you toast, which lies over the header for a while
    await page.reload()
    await expect(lentNotice(page)).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await page.screenshot({ path: "e2e/test-results/lent-item.png" })

    await page.goto("/lendings")
    await expect(
      page.getByRole("main").getByRole("listitem").filter({ hasText: name }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await page.screenshot({ path: "e2e/test-results/my-lendings.png" })
  })

  test("an item can stay in the space, or be away for limited days (LEND-002)", async ({
    authenticatedPage: page,
  }) => {
    const name = uniqueName("Standbohrmaschine")
    const itemId = await addItem(name)
    const edit = async (rules: { lendable: boolean; maxDays?: string }) => {
      await page.goto(`/items/add?itemId=${itemId}`)
      await page
        .getByRole("checkbox", { name: "Kann ausgeliehen werden" })
        .setChecked(rules.lendable)
      if (rules.maxDays !== undefined) {
        await page
          .getByRole("spinbutton", { name: "Höchstens so viele Tage" })
          .fill(rules.maxDays)
      }
      await page.getByRole("button", { name: "Speichern" }).click()
      await expect(page).toHaveURL(`/i/${itemId}`)
    }

    // It stays here: the page says so, and nobody is offered to borrow it
    await edit({ lendable: false })
    await expect(
      page.getByText("Bleibt im Space, kann nicht ausgeliehen werden."),
    ).toBeVisible()
    expect(await moreEntries(page)).not.toContain("Ausleihen")

    // At most 2 days: the dialog says so and won't take a later end
    await edit({ lendable: true, maxDays: "2" })
    await expect(page.getByText("Bleibt im Space")).toHaveCount(0)
    await chooseMore(page, "Ausleihen")
    const dialog = page.getByRole("dialog", { name: "Ausleihen" })
    await expect(dialog).toContainText("Höchstens 2 Tage.")
    // The calendar offers today up to the last allowed day, nothing else
    const offered = []
    for (const offset of [-1, 0, 2, 3]) {
      if (await choosable(dialog, bonnDay(offset))) offered.push(offset)
    }
    expect(offered).toEqual([0, 2])
    // The last day can be chosen to its end
    await dayCell(dialog, bonnDay(2)).getByRole("button").click()
    await expect(dialog.getByLabel("Uhrzeit")).toHaveValue("23:59")
    await dialog.getByLabel("Ich bringe es bis dahin zurück").check()
    await dialog.getByRole("button", { name: "Ausleihen" }).click()
    await expect(dialog).toBeHidden()
    await expect(lentNotice(page)).toBeVisible()
  })

  test("a week is the usual limit; no limit is chosen on purpose (LEND-002)", async ({
    authenticatedPage: page,
  }) => {
    await page.goto("/items/add")
    const days = page.getByRole("spinbutton", {
      name: "Höchstens so viele Tage",
    })
    await expect(days).toHaveValue("7")
    // Emptying the field doesn't mean "no limit"
    await page.getByLabel("Name", { exact: true }).fill(uniqueName("Leer"))
    await days.fill("")
    await page.getByRole("button", { name: "Ohne Ort erstellen" }).click()
    await expect(
      page.getByText("Bitte eine Zahl von Tagen angeben"),
    ).toBeVisible()

    const name = uniqueName("Leiter")
    const itemId = await addItem(name)
    await page.goto(`/items/add?itemId=${itemId}`)
    await expect(days).toHaveValue("7")
    await page.getByRole("checkbox", { name: "Ohne Grenze" }).check()
    await expect(days).toBeDisabled()
    await page.getByRole("button", { name: "Speichern" }).click()
    await expect(page).toHaveURL(`/i/${itemId}`)

    await chooseMore(page, "Ausleihen")
    const dialog = page.getByRole("dialog", { name: "Ausleihen" })
    await expect(dialog).not.toContainText("Höchstens")
    expect(await choosable(dialog, bonnDay(40))).toBe(true)
  })
})
