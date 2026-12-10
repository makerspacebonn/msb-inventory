import { randomUUID } from "node:crypto"
import { eq } from "drizzle-orm"
import {
  AccountTable,
  ChangelogTable,
  DeletedUserTable,
  LabelSheetTable,
  SessionTable,
  UserTable,
} from "../../src/drizzle/schema"
import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"
import { uniqueName } from "../fixtures/names"
import { tooSmall } from "../fixtures/sizes"

// PRIV-002: admins see what is stored about a person and can delete it

const db = openDatabase()
test.afterAll(() => db.$client.end())

const DAY = 24 * 60 * 60 * 1000

/** A member with everything the app stores about a person */
async function aMember() {
  const id = randomUUID()
  const member = {
    id,
    name: uniqueName("Mitglied"),
    email: `${id}@example.com`,
    token: `token-${id}`,
    changedItem: uniqueName("Geändert"),
  }
  await db
    .insert(UserTable)
    .values({ id, name: member.name, email: member.email })
  await db.insert(SessionTable).values({
    id,
    userId: id,
    token: member.token,
    expiresAt: new Date(Date.now() + 7 * DAY),
    ipAddress: "203.0.113.42",
    userAgent: "Testbrowser 1.0",
  })
  await db.insert(AccountTable).values({
    id,
    userId: id,
    accountId: `kanidm-${id}`,
    providerId: "kanidm",
    accessToken: `secret-${id}`,
  })
  await db.insert(LabelSheetTable).values({
    userId: id,
    state: {
      collecting: false,
      entries: [
        { kind: "item", id: 1, name: "Gesammeltes Etikett", copies: 1 },
      ],
      startByTemplate: {},
    },
  })
  await db.insert(ChangelogTable).values({
    entityType: "item",
    // No such item, so the entry shows the name below
    entityId: 2_000_000_000,
    changeType: "delete",
    userId: id,
    beforeValues: { name: member.changedItem },
    changedFields: [],
  })
  return member
}

async function removeMember({ id }: { id: string }) {
  await db.delete(ChangelogTable).where(eq(ChangelogTable.userId, id))
  await db.delete(UserTable).where(eq(UserTable.id, id))
  await db.delete(DeletedUserTable).where(eq(DeletedUserTable.userId, id))
}

test("an admin sees what is stored about a person", async ({
  adminPage: page,
}) => {
  const member = await aMember()
  try {
    await page.getByRole("button", { name: "Menü öffnen" }).click()
    await page
      .getByRole("dialog", { name: "Menü" })
      .getByRole("link", { name: "Konten" })
      .click()
    await page.getByRole("link", { name: member.name }).click()

    await expect(
      page.getByRole("heading", { level: 1, name: member.name }),
    ).toBeVisible()
    const part = (name: RegExp) => page.getByRole("region", { name })
    await expect(part(/^Konto$/)).toContainText(member.email)
    await expect(part(/^Anmeldesitzungen \(1\)/)).toContainText("203.0.113.42")
    await expect(part(/^Anmeldesitzungen/)).toContainText("Testbrowser 1.0")
    await expect(part(/^Login-Verknüpfungen \(1\)/)).toContainText(
      `kanidm-${member.id}`,
    )
    await expect(part(/^Etikettenbogen \(1\)/)).toContainText(
      "Gesammeltes Etikett",
    )
    await expect(part(/^Änderungen am Inventar \(1\)/)).toBeVisible()

    // Reloaded, the page's source has all its data: no tokens in there
    const source = await (await page.reload())?.text()
    expect(source).toContain(member.email)
    expect(source).not.toContain(member.token)
    expect(source).not.toContain(`secret-${member.id}`)

    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 812 })
      for (const url of ["/users", `/users/${member.id}`]) {
        await page.goto(url, { waitUntil: "networkidle" })
        expect(await tooSmall(page)).toEqual([])
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        )
        expect(overflow).toBeLessThanOrEqual(0)
      }
    }
  } finally {
    await removeMember(member)
  }
})

// SEC-011: a member with a new Kanidm identity is refused until an admin
// removes the old link; the next login then links again by email
test("an admin removes a login link", async ({ adminPage: page }) => {
  const member = await aMember()
  try {
    await page.goto(`/users/${member.id}`, { waitUntil: "networkidle" })
    const logins = page.getByRole("region", { name: /^Login-Verknüpfungen/ })
    await expect(logins).toHaveAccessibleName("Login-Verknüpfungen (1)")

    await logins
      .getByRole("button", { name: `Verknüpfung kanidm-${member.id} lösen` })
      .click()

    await expect(page.getByText("Verknüpfung gelöst")).toBeVisible()
    await expect(
      page.getByRole("region", { name: "Login-Verknüpfungen (0)" }),
    ).toContainText("Keine Verknüpfungen")
    expect(
      await db.$count(AccountTable, eq(AccountTable.userId, member.id)),
    ).toBe(0)
    // The account itself stays
    expect(await db.$count(UserTable, eq(UserTable.id, member.id))).toBe(1)
  } finally {
    await removeMember(member)
  }
})

test("an admin deletes an account after confirming", async ({
  adminPage: page,
  browser,
}) => {
  const member = await aMember()
  const other = await aMember()
  const entry = page
    .getByTestId("changelog-entry")
    .filter({ hasText: member.changedItem })
  try {
    await page.goto("/changelog")
    await expect(entry).toContainText(member.name)

    await page.goto(`/users/${member.id}`, { waitUntil: "networkidle" })
    const section = page.getByRole("region", { name: "Konto löschen" })
    await expect(section).toContainText("Backups enthalten das Konto weiterhin")
    const open = section.getByRole("button", { name: "Konto löschen" })
    const dialog = page.getByRole("dialog", { name: "Konto löschen" })

    // Cancelling keeps it
    await open.click()
    await expect(dialog).toContainText(member.email)
    await dialog.getByRole("button", { name: "Abbrechen" }).click()
    await expect(dialog).toBeHidden()
    expect(await db.$count(UserTable, eq(UserTable.id, member.id))).toBe(1)

    await open.click()
    await dialog.getByRole("button", { name: "Löschen" }).click()
    await expect(page).toHaveURL(/\/users$/)
    await expect(page.getByRole("link", { name: other.name })).toBeVisible()
    await expect(page.getByRole("link", { name: member.name })).toHaveCount(0)

    // Everything that belongs to the account is gone, and only that
    for (const [{ id }, left] of [
      [member, 0],
      [other, 1],
    ] as const) {
      expect([
        await db.$count(UserTable, eq(UserTable.id, id)),
        await db.$count(SessionTable, eq(SessionTable.userId, id)),
        await db.$count(AccountTable, eq(AccountTable.userId, id)),
        await db.$count(LabelSheetTable, eq(LabelSheetTable.userId, id)),
      ]).toEqual([left, left, left, left])
    }

    // The change stays, without the name
    await page.goto("/changelog")
    await expect(entry).toContainText("Gelöschter Benutzer")
    await expect(entry).not.toContainText(member.name)

    // The old login no longer works, the other person's does
    for (const [{ token }, loggedIn] of [
      [member, false],
      [other, true],
    ] as const) {
      const context = await browser.newContext()
      await loginWithToken(context, token)
      const theirs = await context.newPage()
      await theirs.goto("/", { waitUntil: "networkidle" })
      await expect(
        theirs.getByRole("button", { name: "Abmelden" }),
      ).toHaveCount(loggedIn ? 1 : 0)
      await context.close()
    }
  } finally {
    await removeMember(member)
    await removeMember(other)
  }
})

test("an admin can't delete their own account", async ({ adminPage: page }) => {
  await page.goto("/users/e2e-admin")
  const section = page.getByRole("region", { name: "Konto löschen" })
  await expect(section).toContainText("nur ein anderer Admin")
  await expect(section.getByRole("button")).toHaveCount(0)
})

test("members without admin rights don't get to the accounts", async ({
  authenticatedPage: page,
}) => {
  await page.getByRole("button", { name: "Menü öffnen" }).click()
  const menu = page.getByRole("dialog", { name: "Menü" })
  await expect(menu.getByRole("link", { name: "Changelog" })).toBeVisible()
  await expect(menu.getByRole("link", { name: "Konten" })).toHaveCount(0)

  for (const url of ["/users", "/users/e2e-admin"]) {
    await page.goto(url)
    await expect(
      page.getByText("Dafür brauchst du Admin-Rechte."),
    ).toBeVisible()
    await expect(page.getByText("e2e-admin@example.com")).toHaveCount(0)
  }
})
