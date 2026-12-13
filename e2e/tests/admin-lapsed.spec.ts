import { expect, loginWithToken, test } from "../fixtures/auth.fixture"
import { aMember, anAccessToken } from "../fixtures/records"

// When Kanidm's login of an admin ends, the app can't confirm the admin
// rights; they wait for a new login, and the admin is told so (SEC-010)

const MESSAGE =
  "Deine Anmeldung bei Kanidm ist abgelaufen. Melde dich neu an, dann hast du wieder Admin-Rechte."

test.describe("Admin rights waiting for a new login", () => {
  test("an admin sees why and logs in anew from any page", async ({
    page,
    context,
  }) => {
    const admin = await aMember({ adminLapsed: true })
    await loginWithToken(context, admin.token)
    await page.goto("/items")

    const notice = page.getByRole("status").filter({ hasText: MESSAGE })
    await expect(notice).toBeVisible()
    await expect(
      notice.getByRole("link", { name: "Neu anmelden" }),
    ).toHaveAttribute("href", "/login?redirect=%2Fitems&auto=true")

    // Admin pages say the same instead of "no admin rights"
    await page.goto("/settings")
    await expect(page.getByRole("heading", { name: MESSAGE })).toBeVisible()
  })

  test("members whose rights aren't waiting see no notice", async ({
    page,
    context,
  }) => {
    const member = await aMember()
    await loginWithToken(context, member.token)
    await page.goto("/items")
    await expect(page.locator("header").getByText(member.name)).toBeVisible()
    await expect(page.getByText(MESSAGE)).toHaveCount(0)
  })

  test("an AI assistant is told the same", async ({ request }) => {
    const admin = await aMember({ adminLapsed: true })
    const token = await anAccessToken(admin.id)
    const response = await request.post("/api/mcp", {
      headers: {
        accept: "application/json, text/event-stream",
        authorization: `Bearer ${token}`,
      },
      data: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "create_synonym_group",
          arguments: { words: ["Eins", "Zwei"] },
        },
      },
    })
    const { result } = await response.json()
    expect(result).toEqual({
      content: [{ type: "text", text: MESSAGE }],
      isError: true,
    })
  })
})
