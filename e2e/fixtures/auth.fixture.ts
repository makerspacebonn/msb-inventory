import crypto from "node:crypto"
import {
  type BrowserContext,
  test as base,
  expect,
  type Page,
} from "@playwright/test"
import { aMember, type Member } from "./records"

export const TEST_USER = {
  email: "e2e-user@example.com",
  name: "E2E Test User",
}

export const TEST_ADMIN = {
  email: "e2e-admin@example.com",
  name: "E2E Admin",
}

export type TestFixtures = {
  authenticatedPage: Page
  /**
   * Logged in as a new member of the test's own: for what belongs to the
   * user (lendings, label sheet, limits), so no other test sees or changes it
   */
  memberPage: Page
  member: Member
  adminPage: Page
  logoutTestPage: Page
  phoneLogoutTestPage: Page
}

// These tokens match the ones in scripts/seed-e2e-data.ts
// Sessions are pre-created in the database when seeding
const E2E_SESSION_TOKEN = "e2e-test-session-token-12345"
// Separate session for logout test - can be safely invalidated without affecting other tests
const E2E_LOGOUT_SESSION_TOKEN = "e2e-logout-session-token-67890"
// Separate session for the logout test on a phone, which runs in parallel
const E2E_PHONE_LOGOUT_SESSION_TOKEN = "e2e-phone-logout-session-token-13579"
// Session for the seeded e2e-admin, for admin-only actions
const E2E_ADMIN_SESSION_TOKEN = "e2e-admin-session-token-24680"

/**
 * Sign a session token using HMAC-SHA256 with BETTER_AUTH_SECRET.
 * better-auth requires tokens to be signed in the format: {token}.{base64Signature}
 */
function signSessionToken(token: string): string {
  const secret =
    process.env.BETTER_AUTH_SECRET || "e2e-test-secret-key-at-least-32-chars"
  const signature = crypto
    .createHmac("sha256", secret)
    .update(token)
    .digest("base64")
  return `${token}.${signature}`
}

/**
 * Set the session cookie for the pre-seeded e2e-user.
 * This allows tests to be authenticated without going through the login UI.
 * @param token - The session token to use (defaults to main E2E session)
 */
async function setAuthCookie(
  context: BrowserContext,
  token: string = E2E_SESSION_TOKEN,
): Promise<void> {
  const baseUrl = process.env.E2E_BASE_URL || "http://localhost:3001"
  const domain = new URL(baseUrl).hostname

  // Sign the token as better-auth expects
  const signedToken = signSessionToken(token)

  // Set the session cookie that better-auth expects
  await context.addCookies([
    {
      name: "better-auth.session_token",
      value: encodeURIComponent(signedToken),
      domain,
      path: "/",
      httpOnly: true,
      secure: false, // Required for HTTP in test environment
      sameSite: "Lax",
      // Expires in 30 days (matches the seeded session)
      expires: Math.floor((Date.now() + 30 * 24 * 60 * 60 * 1000) / 1000),
    },
  ])
}

/**
 * Ends the login of an open page, for this browser only: the seeded session
 * is shared with other tests. Waits for what the page loads in the background
 * first (e.g. the label sheet); refused, it would already show that the login
 * has ended, before the test's next step
 */
export async function endLogin(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle")
  await page.context().clearCookies()
}

/**
 * Opens the form for a new item and enters its name. Waits until the page has
 * started: the form comes from the server, and its buttons do nothing before
 * React takes over
 */
export async function startNewItem(page: Page, name: string): Promise<void> {
  await page.goto("/items/add")
  // Only known in the browser, so it shows that the page has started
  await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
  await page.getByLabel("Name", { exact: true }).fill(name)
}

/** Logs a browser context in with a session the test created itself */
export async function loginWithToken(
  context: BrowserContext,
  token: string,
): Promise<void> {
  await setAuthCookie(context, token)
}

/** Logs a browser context in as the seeded e2e-user, e.g. once more */
export async function loginAsTestUser(context: BrowserContext): Promise<void> {
  await setAuthCookie(context)
}

/** Logs a browser context in as a member the test created (`aMember`) */
export async function loginAs(
  context: BrowserContext,
  member: Pick<Member, "token">,
): Promise<void> {
  await setAuthCookie(context, member.token)
}

export const test = base.extend<TestFixtures>({
  authenticatedPage: async ({ page, context }, use) => {
    // Set the session cookie for the pre-seeded e2e-user
    await setAuthCookie(context)

    // Navigate and verify authentication worked by checking for user name in header
    await page.goto("/")
    await expect(page.locator("header").getByText(TEST_USER.name)).toBeVisible({
      timeout: 5000,
    })

    await use(page)
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the fixtures a fixture needs from this pattern
  member: async ({}, use) => {
    await use(await aMember())
  },
  memberPage: async ({ page, context, member }, use) => {
    await loginAs(context, member)
    await page.goto("/")
    // The page has started
    await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible()
    await use(page)
  },
  adminPage: async ({ page, context }, use) => {
    await setAuthCookie(context, E2E_ADMIN_SESSION_TOKEN)

    await page.goto("/")
    await expect(page.locator("header").getByText(TEST_ADMIN.name)).toBeVisible(
      { timeout: 5000 },
    )

    await use(page)
  },
  logoutTestPage: async ({ page, context }, use) => {
    // Use separate logout session token - can be safely invalidated
    // without affecting other parallel tests
    await setAuthCookie(context, E2E_LOGOUT_SESSION_TOKEN)

    // Navigate and verify authentication worked
    await page.goto("/")
    await expect(page.locator("header").getByText(TEST_USER.name)).toBeVisible({
      timeout: 5000,
    })

    await use(page)
  },
  phoneLogoutTestPage: async ({ page, context }, use) => {
    await setAuthCookie(context, E2E_PHONE_LOGOUT_SESSION_TOKEN)

    // On a phone the user name sits in the menu; the add-item button in the
    // header is only shown to logged-in users
    await page.goto("/")
    await expect(
      page.getByRole("banner").getByRole("link", { name: "Item hinzufügen" }),
    ).toBeVisible({ timeout: 5000 })

    await use(page)
  },
})

export { expect } from "@playwright/test"
