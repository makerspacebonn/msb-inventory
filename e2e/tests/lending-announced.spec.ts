import type { Browser, Locator } from "@playwright/test"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { PHONE } from "../fixtures/devices"
import {
  announceFor,
  bonnDay,
  choosable,
  dayCell,
  lendTo,
  openLendDialog,
} from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem, aMember } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Lendings announced for later (LEND-004)

/** The one calendar for a later lending: pickup day, then return day */
const periodPicker = (dialog: Locator) =>
  dialog.getByRole("group", { name: "Abholen und zurück" })
const endPicker = (dialog: Locator) =>
  dialog.getByRole("group", { name: "Zurück am" })

/** "20.12.2026", as the page writes a Bonn day */
const german = (day: string) =>
  `${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}`

/** A page of another member of their own */
async function memberPage(browser: Browser) {
  const member = await aMember()
  const context = await browser.newContext()
  await loginWithToken(context, member.token)
  return { page: await context.newPage(), close: () => context.close() }
}

test.describe("Announced lendings", () => {
  test("a member announces a lending; everyone sees it, and it can be called off", async ({
    authenticatedPage: page,
    browser,
  }) => {
    const name = uniqueName("Beamer")
    const itemId = await addItem(name)
    await page.goto(`/i/${itemId}`)

    const dialog = await openLendDialog(page)
    await dialog.getByRole("button", { name: "Später" }).click()
    const period = periodPicker(dialog)
    // Nothing is chosen at first
    await expect(period).toContainText("Tippe auf den Tag der Abholung.")
    await expect(period.locator('[aria-selected="true"]')).toHaveCount(0)
    await expect(dialog.getByLabel("Uhrzeit der Abholung")).toHaveCount(0)

    // The pickup day, and no return day until it's tapped
    await dayCell(period, bonnDay(3)).getByRole("button").click()
    await expect(period).toContainText("Tippe jetzt auf den Tag der Rückgabe.")
    await expect(period.locator('[aria-selected="true"]')).toHaveCount(1)
    await expect(dialog.getByLabel("Uhrzeit der Abholung")).toHaveValue("10:00")
    await expect(dialog.getByLabel("Uhrzeit der Rückgabe")).toHaveCount(0)
    await dialog.getByLabel("Ich bringe es bis dahin zurück").check()
    await dialog.getByRole("button", { name: "Ankündigen" }).click()
    await expect(dialog.getByRole("alert")).toHaveText(
      "Bitte den Tag der Rückgabe wählen.",
    )

    // Back after the pickup, and within the item's week from it
    expect(await choosable(period, bonnDay(2))).toBe(false)
    expect(await choosable(period, bonnDay(11))).toBe(false)
    await dayCell(period, bonnDay(10)).getByRole("button").click()
    await expect(dialog.getByLabel("Uhrzeit der Rückgabe")).toHaveValue("23:59")
    await dialog.getByRole("button", { name: "Ankündigen" }).click()
    await expect(dialog).toBeHidden()

    const announced = page.getByRole("region", { name: "Angekündigt" })
    await expect(announced).toContainText(
      `${german(bonnDay(3))}, 10:00 bis ${german(bonnDay(10))}, 23:59 Uhr (du)`,
    )
    // Not lent yet
    await expect(page.getByRole("region", { name: "Ausgeliehen" })).toHaveCount(
      0,
    )
    await page.goto("/lendings")
    await expect(
      page.getByRole("main").getByRole("listitem").filter({ hasText: name }),
    ).toContainText("Angekündigt:")

    // Another member sees when, not who, and can't call it off
    const other = await memberPage(browser)
    await other.page.goto(`/i/${itemId}`)
    const seen = other.page.getByRole("region", { name: "Angekündigt" })
    await expect(seen).toContainText(german(bonnDay(3)))
    await expect(seen).not.toContainText("(du)")
    await expect(seen.getByRole("button", { name: "Absagen" })).toHaveCount(0)
    await other.close()

    await page.goto(`/i/${itemId}`)
    await announced.getByRole("button", { name: "Absagen" }).click()
    await expect(announced).toHaveCount(0)
  })

  test("the calendars offer only times nobody has booked", async ({
    authenticatedPage: page,
  }) => {
    const borrower = await aMember()
    const itemId = await addItem(uniqueName("Laptop"))
    // Booked from in five days, for three days
    await announceFor(borrower.id, itemId, 5, 3)
    await page.goto(`/i/${itemId}`)

    const dialog = await openLendDialog(page)
    // Lent now, it must be back before the booking starts
    const end = endPicker(dialog)
    expect(await choosable(end, bonnDay(5))).toBe(true)
    expect(await choosable(end, bonnDay(6))).toBe(false)

    // Later, it can't start on the days booked whole
    await dialog.getByRole("button", { name: "Später" }).click()
    const start = periodPicker(dialog)
    const offered = []
    for (const offset of [4, 5, 6, 7, 8, 9]) {
      if (await choosable(start, bonnDay(offset))) offered.push(offset)
    }
    expect(offered).toEqual([4, 5, 8, 9])
  })

  test("while it's away, it can be announced for after", async ({
    authenticatedPage: page,
  }) => {
    const borrower = await aMember()
    const itemId = await addItem(uniqueName("Stichsäge"))
    await lendTo(borrower.id, itemId, 2)
    await page.goto(`/i/${itemId}`)

    const dialog = await openLendDialog(page)
    await expect(dialog.getByRole("button", { name: "Jetzt" })).toBeDisabled()
    await expect(
      dialog.getByRole("button", { name: "Später" }),
    ).toHaveAttribute("aria-pressed", "true")
    await expect(dialog.getByText("Gerade ist es ausgeliehen.")).toBeVisible()

    // Tomorrow it's away all day; the day after until it's due
    const period = periodPicker(dialog)
    expect(await choosable(period, bonnDay(1))).toBe(false)
    await dayCell(period, bonnDay(2)).getByRole("button").click()
    await dialog.getByLabel("Uhrzeit der Abholung").fill("00:01")
    await dayCell(period, bonnDay(4)).getByRole("button").click()
    await dialog.getByLabel("Ich bringe es bis dahin zurück").check()
    await dialog.getByRole("button", { name: "Ankündigen" }).click()
    await expect(dialog.getByRole("alert")).toHaveText(
      "In dieser Zeit ist es schon ausgeliehen.",
    )

    // A tap after both days starts over: from the day after it's due
    await expect(period).toContainText(
      "Zum Ändern wieder auf den Tag der Abholung tippen.",
    )
    await dayCell(period, bonnDay(3)).getByRole("button").click()
    await dayCell(period, bonnDay(4)).getByRole("button").click()
    await dialog.getByRole("button", { name: "Ankündigen" }).click()
    await expect(dialog).toBeHidden()
    await expect(
      page.getByRole("region", { name: "Angekündigt" }),
    ).toContainText(german(bonnDay(3)))
  })

  test("two members can't take it for the same time", async ({
    authenticatedPage: page,
    browser,
  }) => {
    const itemId = await addItem(uniqueName("Einmal"))
    const other = await memberPage(browser)
    await page.goto(`/i/${itemId}`)
    await other.page.goto(`/i/${itemId}`)
    const first = await openLendDialog(page)
    const second = await openLendDialog(other.page)

    await dayCell(first, bonnDay(1)).getByRole("button").click()
    await first.getByLabel("Ich bringe es bis dahin zurück").check()
    await first.getByRole("button", { name: "Ausleihen" }).click()
    await expect(first).toBeHidden()

    // The second dialog was opened while it was free: the server refuses
    await dayCell(second, bonnDay(1)).getByRole("button").click()
    await second.getByLabel("Ich bringe es bis dahin zurück").check()
    await second.getByRole("button", { name: "Ausleihen" }).click()
    await expect(
      other.page.getByText("In dieser Zeit ist es schon ausgeliehen."),
    ).toBeVisible()
    await other.close()
  })

  test("fits a phone (375 px)", async ({ authenticatedPage: page }) => {
    await page.setViewportSize(PHONE)
    const itemId = await addItem(uniqueName("Leinwand"))
    await page.goto(`/i/${itemId}`)
    const dialog = await openLendDialog(page)
    await dialog.getByRole("button", { name: "Später" }).click()
    expect(await tooSmall(page)).toEqual([])
  })
})
