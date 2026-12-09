import { expect, TEST_USER, test } from "../fixtures/auth.fixture"

test.describe("Session Management", () => {
  test("shows the user and a logout button when authenticated", async ({
    authenticatedPage: page,
  }) => {
    await expect(
      page.getByRole("banner").getByText(TEST_USER.name),
    ).toBeVisible()
    await expect(page.getByRole("button", { name: "Abmelden" })).toBeEnabled()
  })

  test("logs out", async ({ logoutTestPage: page }) => {
    // Uses a dedicated session that can be invalidated without affecting
    // other parallel tests
    const banner = page.getByRole("banner")
    await expect(banner.getByText(TEST_USER.name)).toBeVisible()

    await page.getByRole("button", { name: "Abmelden" }).click()

    await expect(banner.getByRole("link", { name: "Anmelden" })).toBeVisible()
    await expect(banner.getByText(TEST_USER.name)).toHaveCount(0)
    // Logging out on purpose needs no hint that the login has ended
    await expect(
      page.getByRole("dialog", { name: "Du bist nicht mehr angemeldet" }),
    ).toHaveCount(0)
  })

  test.describe("on a phone", () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test("logs out from the menu", async ({ phoneLogoutTestPage: page }) => {
      await page.getByRole("button", { name: "Menü öffnen" }).click()
      const menu = page.getByRole("dialog", { name: "Menü" })
      await expect(menu.getByText(TEST_USER.name)).toBeVisible()

      // Wait for the server to end the session: while the menu is open the
      // header is hidden from the accessibility tree, so it can't show this
      const signedOut = page.waitForResponse(
        (r) => r.url().includes("/api/auth/sign-out") && r.ok(),
      )
      await menu.getByRole("button", { name: "Abmelden" }).click()
      await signedOut

      await expect(
        page.getByRole("banner").getByRole("link", { name: "Item hinzufügen" }),
      ).toHaveCount(0)
      // The session is gone, also after reloading
      await page.reload()
      await page.getByRole("button", { name: "Menü öffnen" }).click()
      await expect(
        page.getByRole("dialog", { name: "Menü" }).getByRole("link", {
          name: "Anmelden",
        }),
      ).toBeVisible()
    })
  })
})

test.describe("Accounts", () => {
  // Login is only through Kanidm. An open email/password signup would let
  // anyone log in, and could take over a member's account on their first
  // Kanidm login (linked by email)
  test("can't be created or used with email and password", async ({
    request,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? "").origin
    const credentials = {
      email: `signup-${Date.now()}-${Math.random().toString(36).slice(2)}@example.invalid`,
      password: "a-long-enough-password",
    }

    const signUp = await request.post("/api/auth/sign-up/email", {
      headers: { Origin: origin },
      data: { ...credentials, name: "Signup Probe" },
    })
    expect(signUp.ok()).toBe(false)
    expect(signUp.headers()["set-cookie"] ?? "").not.toContain("session_token")

    const signIn = await request.post("/api/auth/sign-in/email", {
      headers: { Origin: origin },
      data: credentials,
    })
    expect(signIn.ok()).toBe(false)
    expect(signIn.headers()["set-cookie"] ?? "").not.toContain("session_token")
  })
})

test.describe("Admin functions of the login library", () => {
  // The app has its own admin pages, which check admin rights with Kanidm
  // (SEC-010). The library's own admin endpoints would skip that check
  test("aren't reachable, not even for admins", async ({ adminPage }) => {
    const origin = new URL(adminPage.url()).origin
    const session = await adminPage.request.get("/api/auth/get-session")
    expect(session.ok()).toBe(true)
    expect(await session.text()).toContain("e2e-admin")

    const listUsers = await adminPage.request.get("/api/auth/admin/list-users")
    expect(listUsers.status()).toBe(404)

    const setRole = await adminPage.request.post("/api/auth/admin/set-role", {
      headers: { Origin: origin },
      data: { userId: "no-such-user", role: "user" },
    })
    expect(setRole.status()).toBe(404)
  })
})
