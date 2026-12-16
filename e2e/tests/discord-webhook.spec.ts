import { DiscordWebhookTable } from "../../src/drizzle/schema"
import { expect, test } from "../fixtures/auth.fixture"
import { openDatabase } from "../fixtures/database"

// An admin sets the Discord channel lendings are posted to (LEND-012).
// Posting itself is tested with a fake channel (discordJob.test.ts): no
// test lending is meant to reach Discord. The webhook is global, so the
// test removes it again

const db = openDatabase()

test.afterAll(async () => {
  await db.delete(DiscordWebhookTable)
})

test("an admin sets the webhook, never sees it again and removes it", async ({
  adminPage: page,
}) => {
  await page.goto("/settings")
  const discord = page.getByRole("region", { name: "Ausleihen in Discord" })
  await expect(discord).toContainText(
    "Ausleihen werden nicht in Discord gepostet",
  )

  const field = discord.getByLabel("Webhook-Adresse")
  await field.fill("https://example.org/api/webhooks/1/abc")
  await discord.getByRole("button", { name: "Speichern" }).click()
  await expect(
    page.getByText(/keine Webhook-Adresse von Discord/),
  ).toBeVisible()

  // A made-up webhook: Discord refuses it, which nobody notices here
  const webhook = "https://discord.com/api/webhooks/1/e2e-not-a-real-token"
  await field.fill(webhook)
  await discord.getByRole("button", { name: "Speichern" }).click()
  await expect(discord).toContainText(
    "Ausleihen und Rückgaben werden in Discord gepostet",
  )
  await expect(discord.getByLabel("Anderer Webhook")).toHaveValue("")
  const served = await (await page.request.get("/settings")).text()
  expect(served.includes("e2e-not-a-real-token")).toBe(false)

  await discord.getByRole("button", { name: "Nicht mehr posten" }).click()
  await expect(discord).toContainText(
    "Ausleihen werden nicht in Discord gepostet",
  )
})
