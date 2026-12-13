import { randomUUID } from "node:crypto"
import { expect, type Locator, type Page } from "@playwright/test"
import { eq } from "drizzle-orm"
import {
  ItemTable,
  LendingTable,
  SessionTable,
  UserTable,
} from "../../src/drizzle/schema"
import { TEST_USER } from "./auth.fixture"
import { openDatabase } from "./database"
import { chooseMore } from "./itemPage"
import { uniqueName } from "./names"

// Helpers for the lending specs (LEND-001 to LEND-003)

const db = openDatabase()

export async function addItem(name: string): Promise<number> {
  const [item] = await db
    .insert(ItemTable)
    .values({ name })
    .returning({ id: ItemTable.id })
  return item.id
}

export async function testUserId(): Promise<string> {
  const [user] = await db
    .select({ id: UserTable.id })
    .from(UserTable)
    .where(eq(UserTable.email, TEST_USER.email))
  return user.id
}

/** A day in Bonn, some days from today, as the calendar names it */
export function bonnDay(offset: number): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
    new Date(Date.now() + offset * 86_400_000),
  )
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

export const lentNotice = (page: Page) =>
  page.getByRole("region", { name: "Ausgeliehen" })

/** A member of their own, logged in with their own session */
export async function aMember(rights: { canManageLendings?: boolean } = {}) {
  const id = randomUUID()
  const member = {
    id,
    name: uniqueName("Mitglied"),
    email: `${id}@example.com`,
    token: `token-${id}`,
  }
  await db.insert(UserTable).values({
    id,
    name: member.name,
    email: member.email,
    canManageLendings: rights.canManageLendings ?? false,
  })
  await db.insert(SessionTable).values({
    id,
    userId: id,
    token: member.token,
    expiresAt: new Date(Date.now() + 86_400_000),
  })
  return member
}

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
