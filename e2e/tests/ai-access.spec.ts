import type { APIRequestContext, Page } from "@playwright/test"
import { and, eq } from "drizzle-orm"
import { ChangelogTable } from "../../src/drizzle/schema"
import { openMenu } from "../fixtures/app"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { PHONE } from "../fixtures/devices"
import { uniqueName } from "../fixtures/names"
import {
  addItem,
  aMember,
  anAccessToken,
  seededLocation,
} from "../fixtures/records"

// AI assistants use the inventory as a member, with a token (AI-006)

const db = openDatabase()

/** Calls the MCP server like Claude Code does, one JSON-RPC request */
async function mcp(
  request: APIRequestContext,
  token: string | null,
  method: string,
  params: object = {},
) {
  return request.post("/api/mcp", {
    headers: {
      accept: "application/json, text/event-stream",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    data: { jsonrpc: "2.0", id: 1, method, params },
  })
}

/** Calls a tool and returns what it answered, read as JSON */
async function tool(
  request: APIRequestContext,
  token: string,
  name: string,
  args: object,
) {
  const response = await mcp(request, token, "tools/call", {
    name,
    arguments: args,
  })
  expect(response.status()).toBe(200)
  const { result } = await response.json()
  expect(result.isError, result.content[0].text).toBeUndefined()
  return JSON.parse(result.content[0].text)
}

const tokenList = (page: Page) =>
  page.getByRole("region", { name: "Deine Zugänge" })

test.describe("KI-Zugang", () => {
  test("a member creates a token, sees it once and can take it back", async ({
    memberPage: page,
  }) => {
    const menu = await openMenu(page)
    await menu.getByRole("link", { name: "KI-Zugang" }).click()
    await expect(page.getByRole("heading", { name: "KI-Zugang" })).toBeVisible()
    await expect(tokenList(page)).toContainText("Du hast keinen KI-Zugang.")

    const name = uniqueName("Claude Code")
    await page.getByLabel("Neuen Zugang erstellen").fill(name)
    await page.getByRole("button", { name: "Zugang erstellen" }).click()

    const created = page.getByRole("region", { name: `Neuer Zugang „${name}“` })
    const token = await created
      .getByLabel("Zugang", { exact: true })
      .inputValue()
    expect(token).toMatch(/^msb_/)
    // The token goes into Claude Code's settings, filled in; the commands
    // only name it, so no shell history keeps it
    const setup = page.getByRole("region", {
      name: "So richtest du Claude Code ein",
    })
    await expect(
      setup.getByRole("textbox", { name: "Schritt 1: Einstellungen" }),
    ).toHaveValue(`{ "env": { "MSB_INVENTORY_TOKEN": "${token}" } }`)
    for (const shell of [
      "Für bash, zsh, fish und PowerShell",
      "Für die Windows-Eingabeaufforderung (cmd)",
    ]) {
      const command = setup.getByRole("textbox", {
        name: `Schritt 2: ${shell}`,
      })
      await expect(command).toHaveValue(
        /^claude mcp add .*\/api\/mcp --header (['"])Authorization: Bearer \$\{MSB_INVENTORY_TOKEN\}\1$/,
      )
      expect(await command.inputValue()).not.toContain(token)
    }
    await expect(tokenList(page)).toContainText(name)
    await expect(tokenList(page)).toContainText("noch nicht benutzt")

    // It works, and the page tells when it was used
    expect((await mcp(page.request, token, "tools/list")).status()).toBe(200)
    await page.reload()
    await expect(page.getByText(token)).toHaveCount(0)
    await expect(tokenList(page)).toContainText("zuletzt benutzt")

    await tokenList(page)
      .getByRole("button", { name: `Zugang „${name}“ entziehen` })
      .click()
    await page
      .getByRole("dialog", { name: "Zugang entziehen?" })
      .getByRole("button", { name: "Entziehen" })
      .click()
    await expect(tokenList(page)).toContainText("Du hast keinen KI-Zugang.")
    expect((await mcp(page.request, token, "tools/list")).status()).toBe(401)
  })

  test("a new token fits on a phone", async ({ memberPage: page }) => {
    await page.setViewportSize(PHONE)
    await page.goto("/ai-access")
    await page.getByLabel("Neuen Zugang erstellen").fill(uniqueName("Handy"))
    await page.getByRole("button", { name: "Zugang erstellen" }).click()
    await expect(
      page.getByRole("button", { name: "Zugang kopieren" }),
    ).toBeInViewport()
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test("only shows the member's own tokens", async ({ memberPage: page }) => {
    const other = await aMember()
    await anAccessToken(other.id)
    await page.goto("/ai-access")
    await expect(tokenList(page)).toContainText("Du hast keinen KI-Zugang.")
  })

  test("refuses requests without a valid token", async ({ request }) => {
    expect((await mcp(request, null, "tools/list")).status()).toBe(401)
    expect((await mcp(request, "msb_gibtesnicht", "tools/list")).status()).toBe(
      401,
    )
  })
})

test.describe("The MCP server", () => {
  test("finds, creates and changes items as the member, in the changelog", async ({
    request,
  }) => {
    const member = await aMember()
    const token = await anAccessToken(member.id)

    const found = await tool(request, token, "search_items", {
      query: "Bohrmaschine Makita",
    })
    expect(found.map((item: { name: string }) => item.name)).toContain(
      "Bohrmaschine Makita",
    )

    const name = uniqueName("Vom Assistenten")
    const item = await tool(request, token, "create_item", {
      name,
      category: "Messtechnik",
      tags: ["KI"],
      links: [{ url: "example.com/anleitung", type: "manual" }],
    })
    expect(item.name).toBe(name)
    expect(item.links).toEqual([
      { url: "https://example.com/anleitung", type: "manual", name: "" },
    ])

    const bench = await seededLocation("Werkbank 2")
    const moved = await tool(request, token, "update_item", {
      id: item.id,
      locationId: bench,
      description: "Vom Assistenten einsortiert",
    })
    expect(moved.locationPath).toBe("Werkstatt → Werkbank 2")
    // What wasn't sent stays as it was
    expect(moved.tags).toEqual(["KI"])
    expect(moved.category).toBe("Messtechnik")

    const entries = await db
      .select({
        changeType: ChangelogTable.changeType,
        userId: ChangelogTable.userId,
      })
      .from(ChangelogTable)
      .where(
        and(
          eq(ChangelogTable.entityType, "item"),
          eq(ChangelogTable.entityId, item.id),
        ),
      )
    expect(entries).toEqual([
      { changeType: "create", userId: member.id },
      { changeType: "update", userId: member.id },
    ])
  })

  test("lists tags with their counts, and finds the items of one", async ({
    request,
  }) => {
    const member = await aMember()
    const token = await anAccessToken(member.id)
    const tag = uniqueName("Etikett")
    const rarer = `${tag} selten`
    const both = await addItem({
      name: uniqueName("Beide"),
      tags: [tag, rarer],
    })
    const one = await addItem({ name: uniqueName("Eins"), tags: [tag] })

    const listed = await tool(request, token, "list_tags", { search: tag })
    expect(listed).toEqual({
      total: 2,
      tags: [
        { tag, count: 2 },
        { tag: rarer, count: 1 },
      ],
    })

    const found = await tool(request, token, "search_items", {
      query: `tag:"${tag}"`,
    })
    expect(found.map((item: { id: number }) => item.id).sort()).toEqual(
      [both, one].sort(),
    )
  })

  test("creates and moves locations, but not into themselves", async ({
    request,
  }) => {
    const member = await aMember()
    const token = await anAccessToken(member.id)
    const outer = await tool(request, token, "create_location", {
      name: uniqueName("Kiste"),
    })
    const inner = await tool(request, token, "create_location", {
      name: uniqueName("Fach"),
      parentId: outer.id,
    })
    expect(inner.path).toBe(`${outer.name} → ${inner.name}`)

    const view = await tool(request, token, "get_location", { id: outer.id })
    expect(view.sublocations).toEqual([{ id: inner.id, name: inner.name }])

    const response = await mcp(request, token, "tools/call", {
      name: "update_location",
      arguments: { id: outer.id, parentId: inner.id },
    })
    const { result } = await response.json()
    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/nicht in sich selbst/)
  })

  test("refuses names of only spaces", async ({ request }) => {
    const member = await aMember()
    const token = await anAccessToken(member.id)
    for (const [name, message] of [
      ["create_item", "Muss mindestens einen Buchstaben haben!"],
      ["create_location", "Der Name darf nicht leer sein"],
    ]) {
      const response = await mcp(request, token, "tools/call", {
        name,
        arguments: { name: "   " },
      })
      const { result } = await response.json()
      expect(result.isError).toBe(true)
      expect(result.content[0].text).toContain(message)
    }
  })

  test("says what is wrong with a change it can't make", async ({
    request,
  }) => {
    const member = await aMember()
    const token = await anAccessToken(member.id)
    const response = await mcp(request, token, "tools/call", {
      name: "update_item",
      arguments: { id: 999_999_999, name: "Gibt es nicht" },
    })
    const { result } = await response.json()
    expect(result).toEqual({
      content: [{ type: "text", text: "Item nicht gefunden" }],
      isError: true,
    })
  })
})
