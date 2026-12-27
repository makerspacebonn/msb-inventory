import { expect, type Locator, type Page } from "@playwright/test"
import { LendingTable } from "../../src/drizzle/schema"
import { bonnDay as bonnDayOf } from "../../src/lib/bonnTime"
import { openDatabase } from "./database"
import { chooseMore } from "./itemPage"

// Helpers for the lending specs (LEND-001 to LEND-003)

const db = openDatabase()

/** A day in Bonn, some days from today, as the calendar names it */
export function bonnDay(offset: number): string {
  return bonnDayOf(new Date(Date.now() + offset * 86_400_000))
}

/** A day of the borrow dialog's calendar, in the month shown */
export const dayCell = (dialog: Locator, day: string) =>
  dialog.locator(`[data-day="${day}"]:not([data-outside])`)

/**
 * Whether the calendar lets you choose a day: going to its month, if the
 * calendar can go there, and finding its button enabled
 */
export async function choosable(
  dialog: Locator,
  day: string,
): Promise<boolean> {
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

/**
 * Taps a day in the calendar, going to its month first: near the end of a
 * month, a day this week can be in the next one
 */
export async function chooseDay(dialog: Locator, day: string): Promise<void> {
  expect(await choosable(dialog, day), `${day} can be chosen`).toBe(true)
  await dayCell(dialog, day).getByRole("button").click()
}

export const lentNotice = (page: Page) =>
  page.getByRole("region", { name: "Ausgeliehen" })

/** An item lent to someone, due some days from now (negative: overdue) */
export async function lendTo(
  userId: string,
  itemId: number,
  dueInDays: number,
): Promise<void> {
  await db.insert(LendingTable).values({
    itemId,
    userId,
    startedAt: new Date(Date.now() - 3 * 86_400_000),
    dueAt: new Date(Date.now() + dueInDays * 86_400_000),
  })
}

/** A lending announced for later: from some days on, for some days */
export async function announceFor(
  userId: string,
  itemId: number,
  fromInDays: number,
  forDays: number,
): Promise<void> {
  const start = Date.now() + fromInDays * 86_400_000
  await db.insert(LendingTable).values({
    itemId,
    userId,
    startedAt: new Date(start),
    dueAt: new Date(start + forDays * 86_400_000),
  })
}

/** Opens the borrow dialog of an item page */
export async function openLendDialog(page: Page): Promise<Locator> {
  await chooseMore(page, "Ausleihen")
  const dialog = page.getByRole("dialog", { name: "Ausleihen" })
  await expect(dialog).toBeVisible()
  return dialog
}
