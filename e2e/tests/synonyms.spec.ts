import type { APIRequestContext, Page } from "@playwright/test"
import { and, eq } from "drizzle-orm"
import {
  ChangelogTable,
  SearchSynonymTable,
  UserTable,
} from "../../src/drizzle/schema"
import { itemLink, searchFor } from "../fixtures/app"
import { expect, TEST_ADMIN, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { theOne } from "../fixtures/defined"
import { uniqueName, uniqueWord } from "../fixtures/names"
import { addItem, aMember, anAccessToken } from "../fixtures/records"

// Words that mean the same in a search (UX-062). The list is global: each
// test uses words of its own, so no other search sees them

const db = openDatabase()

const synonymList = (page: Page) =>
  page.getByRole("list", { name: "Synonymgruppen" })

async function addGroup(page: Page, words: string) {
  await page.goto("/settings")
  await page.getByLabel("Neue Gruppe").fill(words)
  await page.getByRole("button", { name: "Hinzufügen" }).click()
}

/** The names of the found items' links, in the order they are shown */
async function resultOrder(page: Page): Promise<string[]> {
  return page
    .getByRole("main")
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.textContent ?? ""))
}

/** The changes recorded for a synonym group, oldest first */
async function changesOf(groupId: number) {
  return db
    .select({
      changeType: ChangelogTable.changeType,
      userId: ChangelogTable.userId,
    })
    .from(ChangelogTable)
    .where(
      and(
        eq(ChangelogTable.entityType, "searchSynonym"),
        eq(ChangelogTable.entityId, groupId),
      ),
    )
    .orderBy(ChangelogTable.id)
}

/** The seeded e2e admin, who the admin page acts as */
async function seededAdmin() {
  return theOne(
    await db
      .select({ id: UserTable.id })
      .from(UserTable)
      .where(eq(UserTable.email, TEST_ADMIN.email)),
    "the seeded admin",
  )
}

async function groupWith(word: string) {
  const groups = await db.select().from(SearchSynonymTable)
  return groups.find(({ words }) => words.includes(word))
}

test.describe("Synonyms in the search", () => {
  test("a search for one word also finds items that use another, its own first", async ({
    adminPage: page,
  }) => {
    const common = uniqueWord("Dreher")
    const other = uniqueWord("Zieher")
    // The synonym in the name would rank above a mention in a description,
    // but the searched word itself comes first
    const usesOther = uniqueName(`Alter ${other}`)
    const usesCommon = uniqueName("Halterung")
    await addItem({ name: usesOther })
    await addItem({
      name: usesCommon,
      description: `Hält den ${common} an der Wand`,
    })

    await addGroup(page, `${common}, ${other}`)
    await expect(synonymList(page)).toContainText(`${common}, ${other}`)

    await searchFor(page, common)
    await expect(page.getByText(`Auch gesucht: ${other}`)).toBeVisible()
    await expect(itemLink(page, usesOther)).toBeVisible()
    await expect(itemLink(page, usesCommon)).toBeVisible()
    const order = await resultOrder(page)
    const position = (name: string) =>
      order.findIndex((text) => text.includes(name))
    expect(position(usesCommon)).toBeLessThan(position(usesOther))
  })

  test("an admin changes and removes a group, both in the changelog", async ({
    adminPage: page,
  }) => {
    const first = uniqueWord("Lehre")
    const second = uniqueWord("Schieber")
    const third = uniqueWord("Messer")
    const item = uniqueName(`Digitaler ${third}`)
    await addItem({ name: item })
    await addGroup(page, `${first}, ${second}`)
    await expect(synonymList(page)).toContainText(`${first}, ${second}`)
    const group = await groupWith(first)

    await synonymList(page)
      .getByRole("button", { name: `${first}, ${second} ändern` })
      .click()
    await synonymList(page)
      .getByLabel("Wörter")
      .fill(`${first}, ${second}, ${third}`)
    await synonymList(page).getByRole("button", { name: "Speichern" }).click()
    await expect(synonymList(page)).toContainText(
      `${first}, ${second}, ${third}`,
    )

    await searchFor(page, first)
    await expect(itemLink(page, item)).toBeVisible()

    await page.goto("/settings")
    await synonymList(page)
      .getByRole("button", { name: `${first}, ${second}, ${third} löschen` })
      .click()
    await expect(page.getByText(`${first}, ${second}, ${third}`)).toHaveCount(0)

    await searchFor(page, first)
    await expect(itemLink(page, item)).toHaveCount(0)

    const admin = await seededAdmin()
    expect(await changesOf(group?.id ?? 0)).toEqual([
      { changeType: "create", userId: admin.id },
      { changeType: "update", userId: admin.id },
      { changeType: "delete", userId: admin.id },
    ])
  })

  test("refuses a word that another group has", async ({ adminPage: page }) => {
    const shared = uniqueWord("Steckbrett")
    await addGroup(page, `${shared}, ${uniqueWord("Breadboard")}`)
    await expect(synonymList(page)).toContainText(shared)

    await addGroup(page, `${shared.toUpperCase()}, ${uniqueWord("Board")}`)
    await expect(
      page.getByText(`Schon in einer anderen Gruppe: ${shared.toUpperCase()}`),
    ).toBeVisible()
  })
})

/** Calls a tool over MCP as an AI assistant does; the answer as text */
async function mcpTool(
  request: APIRequestContext,
  token: string,
  name: string,
  args: object,
): Promise<{ isError?: boolean; text: string }> {
  const response = await request.post("/api/mcp", {
    headers: {
      accept: "application/json, text/event-stream",
      authorization: `Bearer ${token}`,
    },
    data: {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name, arguments: args },
    },
  })
  expect(response.status()).toBe(200)
  const { result } = await response.json()
  return { isError: result.isError, text: result.content[0].text }
}

test.describe("Synonyms over MCP", () => {
  test("admins keep the list, members only read it", async ({ request }) => {
    const admin = await seededAdmin()
    const adminToken = await anAccessToken(admin.id)
    const memberToken = await anAccessToken((await aMember()).id)
    const one = uniqueWord("Akku")
    const two = uniqueWord("Batterie")
    const three = uniqueWord("Zelle")

    const refused = await mcpTool(
      request,
      memberToken,
      "create_synonym_group",
      {
        words: [one, two],
      },
    )
    expect(refused).toEqual({
      isError: true,
      text: "Dafür brauchst du Admin-Rechte.",
    })

    const created = await mcpTool(request, adminToken, "create_synonym_group", {
      words: [one, two],
    })
    expect(created.isError).toBeUndefined()
    const group = JSON.parse(created.text)
    expect(group.words).toEqual([one, two])

    const listed = await mcpTool(request, memberToken, "list_synonyms", {})
    expect(JSON.parse(listed.text)).toContainEqual(group)

    const updated = await mcpTool(request, adminToken, "update_synonym_group", {
      id: group.id,
      words: [one, two, three],
    })
    expect(JSON.parse(updated.text).words).toEqual([one, two, three])

    const deleted = await mcpTool(request, adminToken, "delete_synonym_group", {
      id: group.id,
    })
    expect(deleted.isError).toBeUndefined()
    expect(await groupWith(one)).toBeUndefined()
    expect(await changesOf(group.id)).toEqual([
      { changeType: "create", userId: admin.id },
      { changeType: "update", userId: admin.id },
      { changeType: "delete", userId: admin.id },
    ])
  })
})
