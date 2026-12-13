import { randomUUID } from "node:crypto"
import type { Browser, Page } from "@playwright/test"
import { and, inArray, isNull } from "drizzle-orm"
import { LendingTable } from "../../src/drizzle/schema"
import { LendingRepository } from "../../src/repositories/LendingRepository"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { addItem, aMember } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { tooSmall } from "../fixtures/sizes"

// Giving back or calling off items lent together in one step (LEND-008)

const db = openDatabase()
const DAY = 86_400_000

type Borrower = { userId: string } | { externalName: string }

/** Items lent together, started some days ago or announced (negative) */
async function lentTogether(
  borrower: Borrower,
  names: string[],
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
    ]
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
    const names = [uniqueName("Pavillon"), uniqueName("Bierbank")]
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
    const names = [uniqueName("Mikro"), uniqueName("Ständer")]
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
    await page.setViewportSize({ width: 375, height: 812 })
    const name = uniqueName("Lötstation")
    await lentTogether({ userId: member.id }, [name, uniqueName("Lötzinn")])
    await page.goto("/lendings")
    await expect(
      groupWith(page, name).getByRole("button", { name: "Alle zurückgeben" }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
  })
})
