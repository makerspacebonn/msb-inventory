import type { Page } from "@playwright/test"
import { eq } from "drizzle-orm"
import {
  ItemGroupMemberTable,
  ItemGroupTable,
  ItemTable,
  LendingTable,
} from "../../src/drizzle/schema"
import { openMenu } from "../fixtures/app"
import { expect, TEST_ADMIN, TEST_USER, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { theOne } from "../fixtures/defined"
import { PHONE } from "../fixtures/devices"
import { chooseMore } from "../fixtures/itemPage"
import { bonnDay, dayCell, lendTo, openLendDialog } from "../fixtures/lending"
import { uniqueName } from "../fixtures/names"
import { addItem, aMember } from "../fixtures/records"
import { tooSmall } from "../fixtures/sizes"

// Lending several items together, all or none (LEND-006)

const db = openDatabase()

const listed = (page: Page) =>
  page.getByRole("list", { name: "Items" }).getByRole("listitem")

async function collect(page: Page, itemId: number) {
  await page.goto(`/i/${itemId}`)
  await chooseMore(page, "Zum Ausleihen sammeln")
  await expect(page.getByText("Zum Ausleihen gesammelt")).toBeVisible()
}

async function openList(page: Page, count: number) {
  await openMenu(page)
  await page.getByRole("link", { name: `Ausleihliste (${count})` }).click()
  await expect(
    page.getByRole("heading", { name: "Zusammen ausleihen" }),
  ).toBeVisible()
}

async function lendingsOf(itemId: number) {
  return db.$count(LendingTable, eq(LendingTable.itemId, itemId))
}

test.describe("Lending together", () => {
  test("collected items are lent together, for the same time", async ({
    authenticatedPage: page,
    adminPage: admin,
  }) => {
    const names = [uniqueName("Mikrofon"), uniqueName("Mischpult")] as const
    const ids = [await addItem(names[0]), await addItem(names[1])]
    for (const id of ids) await collect(page, id)

    // The lending pages show what is collected
    await page.goto("/lendings")
    await expect(
      page.getByRole("region", { name: "Ausleihliste: 2 Items" }),
    ).toBeVisible()

    await openList(page, 2)
    await expect(listed(page)).toHaveCount(2)
    await dayCell(page.getByRole("main"), bonnDay(1))
      .getByRole("button")
      .click()
    await page.getByLabel("Ich bringe sie bis dahin zurück").check()
    await page.getByRole("button", { name: "Ausleihen" }).click()

    await expect(page).toHaveURL("/lendings")
    // Shown together, on the borrower's page and for lending admins
    for (const [viewer, path] of [
      [page, "/lendings"],
      [admin, "/lendings/all"],
    ] as const) {
      await viewer.goto(path)
      const group = viewer
        .getByRole("region", { name: "Zusammen ausgeliehen: 2 Items" })
        .filter({ hasText: names[0] })
      // Collapsed: one line with all of them, opened with a tap
      const toggle = group.getByRole("button", {
        name: /Zusammen ausgeliehen/,
      })
      await expect(toggle).toHaveAttribute("aria-expanded", "false")
      await expect(toggle.getByRole("img")).toHaveCount(0) // photos are decoration
      await expect(toggle).toContainText(names[1]) // for screen readers
      await expect(toggle).toContainText("Zurück bis")
      // Who has them, where it's not one's own page. Both fixture pages
      // share one login, so either account may have lent them
      if (path === "/lendings/all") {
        await expect(toggle).toContainText(
          new RegExp(`Bei (${TEST_USER.name}|${TEST_ADMIN.name})`),
        )
      }
      await expect(group.getByRole("listitem")).toHaveCount(0)
      await toggle.click()
      for (const name of names) {
        await expect(
          group.getByRole("listitem").filter({ hasText: name }),
        ).toContainText("Zurück bis")
      }
    }
    // The list is empty again
    await openMenu(page)
    await expect(page.getByRole("link", { name: /Ausleihliste/ })).toHaveCount(
      0,
    )
  })

  test("all or none: when one is taken, none is lent", async ({
    authenticatedPage: page,
  }) => {
    const free = uniqueName("Stativ")
    const taken = uniqueName("Kamera")
    const freeId = await addItem(free)
    const takenId = await addItem(taken)
    await page.goto(`/lend?items=${freeId},${takenId}`)
    await dayCell(page.getByRole("main"), bonnDay(1))
      .getByRole("button")
      .click()
    await page.getByLabel("Ich bringe sie bis dahin zurück").check()

    // Someone else takes one meanwhile
    await lendTo((await aMember()).id, takenId, 3)
    await page.getByRole("button", { name: "Ausleihen" }).click()
    await expect(
      page.getByText(`Für diese Zeit schon ausgeliehen: ${taken}.`),
    ).toBeVisible()
    expect(await lendingsOf(freeId)).toBe(0)

    // Opened again, it shows that one is away now
    await page.reload()
    await expect(
      page.getByText("Gerade ist eins davon ausgeliehen."),
    ).toBeVisible()
  })

  test("what stays in the space has to be taken out first", async ({
    authenticatedPage: page,
  }) => {
    const stays = uniqueName("Werkbank")
    const goes = uniqueName("Zange")
    const staysId = await addItem(stays)
    await db
      .update(ItemTable)
      .set({ lendable: false })
      .where(eq(ItemTable.id, staysId))
    const goesId = await addItem(goes)
    await page.goto(`/lend?items=${staysId},${goesId}`)
    await expect(listed(page).filter({ hasText: stays })).toContainText(
      "Bleibt im Space",
    )
    await expect(page.getByRole("alert")).toHaveText(
      "Nimm erst heraus, was im Space bleibt.",
    )
    await page.getByRole("button", { name: `${stays} herausnehmen` }).click()
    await expect(listed(page)).toHaveCount(1)
    await expect(page.getByRole("button", { name: "Ausleihen" })).toBeVisible()
  })

  test("a part of a set offers the whole set", async ({
    authenticatedPage: page,
  }) => {
    const parts = [
      uniqueName("Lautsprecher links"),
      uniqueName("Lautsprecher rechts"),
    ] as const
    const ids = [await addItem(parts[0]), await addItem(parts[1])]
    const setName = uniqueName("Boxenset")
    const group = theOne(
      await db
        .insert(ItemGroupTable)
        .values({ name: setName, kind: "set" })
        .returning({ id: ItemGroupTable.id }),
      "the new set",
    )
    await db
      .insert(ItemGroupMemberTable)
      .values(ids.map((itemId) => ({ groupId: group.id, itemId })))

    await page.goto(`/i/${ids[0]}`)
    const dialog = await openLendDialog(page)
    await dialog
      .getByRole("link", {
        name: `Ganzes Set „${setName}“ ausleihen (2 Teile)`,
      })
      .click()
    await expect(listed(page)).toHaveCount(2)

    await page.goto(`/groups/${group.id}`)
    await page.getByRole("link", { name: "Set ausleihen" }).click()
    await expect(listed(page)).toHaveCount(2)
    for (const part of parts) {
      await expect(listed(page).filter({ hasText: part })).toBeVisible()
    }
  })

  test("fits a phone (375 px)", async ({ memberPage: page, member }) => {
    await page.setViewportSize(PHONE)
    const ids = [
      await addItem(
        uniqueName(
          "Rindfleischetikettierungsüberwachungsaufgabenübertragungsgesetz",
        ),
      ),
      await addItem(uniqueName("Kabeltrommel")),
    ]
    await page.goto(`/lend?items=${ids.join(",")}`)
    await expect(listed(page)).toHaveCount(2)
    expect(await tooSmall(page)).toEqual([])

    // Lent together, framed as a group on the borrower's page
    const together = crypto.randomUUID()
    await db.insert(LendingTable).values(
      ids.map((itemId) => ({
        itemId,
        userId: member.id,
        dueAt: new Date(Date.now() + 86_400_000),
        together,
      })),
    )
    await page.goto("/lendings")
    await expect(
      page
        .getByRole("region", { name: "Zusammen ausgeliehen: 2 Items" })
        .filter({ hasText: "Kabeltrommel" }),
    ).toBeVisible()
    expect(await tooSmall(page)).toEqual([])
    await page
      .getByRole("region", { name: "Zusammen ausgeliehen: 2 Items" })
      .filter({ hasText: "Kabeltrommel" })
      .getByRole("button", { name: /Zusammen ausgeliehen/ })
      .click()
    expect(await tooSmall(page)).toEqual([])
  })
})
