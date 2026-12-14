import { randomUUID } from "node:crypto"
import type { Browser, Page } from "@playwright/test"
import { and, eq, inArray, isNull } from "drizzle-orm"
import { LendingTable } from "../../src/drizzle/schema"
import { LendingRepository } from "../../src/repositories/LendingRepository"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { defined } from "../fixtures/defined"
import { PHONE } from "../fixtures/devices"
import {
  announceFor,
  bonnDay,
  choosable,
  dayCell,
  openLendDialog,
} from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem, aMember } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Giving back or calling off items lent together in one step (LEND-008)

const db = openDatabase()
const DAY = 86_400_000

type Borrower = { userId: string } | { externalName: string }

/** Items lent together, started some days ago or announced (negative) */
async function lentTogether(
  borrower: Borrower,
  names: readonly string[],
  startedDaysAgo = 1,
): Promise<{ together: string; itemIds: number[] }> {
  const together = randomUUID()
  const itemIds = []
  for (const name of names) itemIds.push(await addItem(name))
  const startedAt = new Date(Date.now() - startedDaysAgo * DAY)
  await db.insert(LendingTable).values(
    itemIds.map((itemId) => ({
      itemId,
      ...("userId" in borrower
        ? { userId: borrower.userId }
        : { externalName: borrower.externalName, externalContact: "0228 1" }),
      startedAt,
      dueAt: new Date(startedAt.getTime() + 3 * DAY),
      together,
    })),
  )
  return { together, itemIds }
}

const stillLent = (itemIds: number[]) =>
  db.$count(
    LendingTable,
    and(inArray(LendingTable.itemId, itemIds), isNull(LendingTable.returnedAt)),
  )

const groupWith = (page: Page, name: string) =>
  page.getByRole("region", { name: /Zusammen ausgeliehen/ }).filter({
    hasText: name,
  })

async function asMember(browser: Browser) {
  const member = await aMember()
  const context = await browser.newContext()
  await loginWithToken(context, member.token)
  return { member, page: await context.newPage() }
}

test.describe("Lent together: in one step", () => {
  test("a borrower gives back one on its own, then the rest at once", async ({
    browser,
  }) => {
    const { member, page } = await asMember(browser)
    const names = [
      uniqueName("Beamer"),
      uniqueName("Leinwand"),
      uniqueName("HDMI-Kabel"),
    ] as const
    const { itemIds } = await lentTogether({ userId: member.id }, names)

    await page.goto("/lendings")
    const group = groupWith(page, names[0])
    await expect(group).toHaveAccessibleName("Zusammen ausgeliehen: 3 Items")
    // One on its own still works
    await group.getByRole("button", { name: /Zusammen ausgeliehen/ }).click()
    await group.getByRole("button", { name: `${names[2]} zurückgeben` }).click()
    await expect(page.getByText("Danke, zurückgegeben")).toBeVisible()
    await expect(group).toHaveAccessibleName("Zusammen ausgeliehen: 2 Items")
    expect(await stillLent(itemIds)).toBe(2)

    await group.getByRole("button", { name: "Alle zurückgeben" }).click()
    await expect(group).toHaveCount(0)
    expect(await stillLent(itemIds)).toBe(0)
    await expect(
      page.getByText("Du hast gerade nichts ausgeliehen."),
    ).toBeVisible()
  })

  test("an announced group is called off at once", async ({ browser }) => {
    const { member, page } = await asMember(browser)
    const names = [uniqueName("Pavillon"), uniqueName("Bierbank")] as const
    const { itemIds } = await lentTogether({ userId: member.id }, names, -2)

    await page.goto("/lendings")
    const group = groupWith(page, names[0])
    await expect(
      group.getByRole("button", { name: "Alle zurückgeben" }),
    ).toHaveCount(0)
    await group.getByRole("button", { name: "Alle absagen" }).click()
    await expect(page.getByText("Abgesagt")).toBeVisible()
    await expect(group).toHaveCount(0)
    expect(
      await db.$count(LendingTable, inArray(LendingTable.itemId, itemIds)),
    ).toBe(0)
  })

  test("a lending admin takes back an external party's group", async ({
    adminPage: admin,
  }) => {
    const names = [uniqueName("Mikro"), uniqueName("Ständer")] as const
    const { itemIds } = await lentTogether(
      { externalName: uniqueName("Kita") },
      names,
    )
    await admin.goto("/lendings/all")
    await groupWith(admin, names[0])
      .getByRole("button", { name: "Alle zurückgenommen" })
      .click()
    await expect(
      admin.getByRole("region", { name: /Notifications/ }),
    ).toContainText("Zurückgenommen")
    await expect(groupWith(admin, names[0])).toHaveCount(0)
    expect(await stillLent(itemIds)).toBe(0)
  })

  test("a lending admin moves the return of a group, all or none (LEND-009)", async ({
    adminPage: admin,
  }) => {
    const names = [uniqueName("Zelt"), uniqueName("Heringe")] as const
    const { together, itemIds } = await lentTogether(
      { externalName: uniqueName("Pfadfinder") },
      names,
    )
    // Someone else has announced the tent for later
    await announceFor(
      (await aMember()).id,
      defined(itemIds[0], "the tent's id"),
      5,
      2,
    )
    const dues = async () =>
      (
        await db
          .select({ dueAt: LendingTable.dueAt })
          .from(LendingTable)
          .where(eq(LendingTable.together, together))
      ).map(({ dueAt }) => dueAt.getTime())

    await admin.goto("/lendings/all")
    const before = await dues()
    const moveTo = async (day: string) => {
      await groupWith(admin, names[1])
        .getByRole("button", { name: "Rückgabe aller ändern" })
        .click()
      const dialog = admin.getByRole("dialog", { name: "Rückgabe ändern" })
      await expect(dialog).toContainText("Alle 2 Items")
      expect(await choosable(dialog, day)).toBe(true)
      await dayCell(dialog, day).getByRole("button").click()
      await dialog.getByLabel("Uhrzeit").fill("18:00")
      await dialog.getByRole("button", { name: "Speichern" }).click()
      return dialog
    }

    // Into the announcement: nothing moves, and it says which one
    const dialog = await moveTo(bonnDay(6))
    await expect(
      admin.getByRole("region", { name: /Notifications/ }),
    ).toContainText(`Für diese Zeit schon ausgeliehen: ${names[0]}.`)
    expect(await dues()).toEqual(before)
    await dialog.getByRole("button", { name: "Schließen" }).click()

    const day = bonnDay(4)
    await expect(await moveTo(day)).toBeHidden()
    const after = await dues()
    expect(new Set(after).size).toBe(1)
    expect(after[0]).not.toBe(before[0])
    await groupWith(admin, names[1])
      .getByRole("button", { name: /Zusammen ausgeliehen/ })
      .click()
    for (const name of names) {
      await expect(
        groupWith(admin, names[1])
          .getByRole("listitem")
          .filter({ hasText: name }),
      ).toContainText(
        `Zurück bis ${day.slice(8)}.${day.slice(5, 7)}.${day.slice(0, 4)}, 18:00 Uhr`,
      )
    }
  })

  test("a group can be named for what it is for (LEND-010)", async ({
    browser,
    adminPage: admin,
  }) => {
    const { page } = await asMember(browser)
    const names = [uniqueName("Hüpfburg"), uniqueName("Gebläse")] as const
    const ids = [await addItem(names[0]), await addItem(names[1])]
    const title = uniqueName("Sommerfest")

    // One item alone needs no name
    await page.goto(`/i/${ids[0]}`)
    const dialog = await openLendDialog(page)
    await expect(dialog.getByLabel(/Wofür/)).toHaveCount(0)

    await page.goto(`/lend?items=${ids.join(",")}`)
    await page.getByLabel(/Wofür/).fill(` ${title} `)
    await dayCell(page.getByRole("main"), bonnDay(1))
      .getByRole("button")
      .click()
    await page.getByLabel("Ich bringe sie bis dahin zurück").check()
    await page.getByRole("button", { name: "Ausleihen" }).click()
    await expect(page).toHaveURL("/lendings")

    for (const [viewer, path] of [
      [page, "/lendings"],
      [admin, "/lendings/all"],
    ] as const) {
      await viewer.goto(path)
      const group = viewer.getByRole("region", {
        name: `Zusammen ausgeliehen: 2 Items, ${title}`,
      })
      // Shown also when collapsed
      await expect(
        group.getByRole("button", { name: /Zusammen ausgeliehen/ }),
      ).toContainText(title)
    }
  })

  test("nobody else ends a member's group", async () => {
    const owner = await aMember()
    const other = await aMember()
    const { together, itemIds } = await lentTogether({ userId: owner.id }, [
      uniqueName("Akkuschrauber"),
      uniqueName("Bitsatz"),
    ])
    const lendings = new LendingRepository(db)
    expect(
      await lendings.giveBackTogether(together, other.id, new Date()),
    ).toBe(0)
    expect(await lendings.cancelTogether(together, other.id, new Date())).toBe(
      0,
    )
    expect(await stillLent(itemIds)).toBe(2)
    // Their own borrower can
    expect(
      await lendings.giveBackTogether(together, owner.id, new Date()),
    ).toBe(2)
  })

  test("fits a phone (375 px)", async ({ browser }) => {
    const { member, page } = await asMember(browser)
    await page.setViewportSize(PHONE)
    const name = uniqueName("Lötstation")
    await lentTogether({ userId: member.id }, [name, uniqueName("Lötzinn")])
    await page.goto("/lendings")
    await expect(
      groupWith(page, name).getByRole("button", { name: "Alle zurückgeben" }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })

  test("the group steps for lending admins fit a phone (375 px)", async ({
    adminPage: admin,
  }) => {
    const name = uniqueName("Bierzeltgarnitur")
    await lentTogether({ externalName: uniqueName("Verein") }, [
      name,
      uniqueName("Sonnenschirm"),
    ])
    await admin.setViewportSize(PHONE)
    await admin.goto("/lendings/all")
    await expect(
      groupWith(admin, name).getByRole("button", {
        name: "Rückgabe aller ändern",
      }),
    ).toBeVisible()
    expect(await tooSmall(admin)).toEqual([])
  })
})
