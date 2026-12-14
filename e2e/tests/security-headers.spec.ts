import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { defined } from "../fixtures/defined"
import { seededItemPage } from "../fixtures/records"

// Collects what the browser blocks because of the content policy, so a
// blocked script, image or font shows up here even if the page looks fine
async function watchPolicyViolations(page: Page) {
  await page.addInitScript(() => {
    const seen: string[] = []
    ;(window as unknown as { cspViolations: string[] }).cspViolations = seen
    document.addEventListener("securitypolicyviolation", (event) => {
      seen.push(
        `${location.pathname}: ${event.violatedDirective} ${event.blockedURI} (${event.sourceFile}:${event.lineNumber})`,
      )
    })
  })
  return () =>
    page.evaluate(
      () => (window as unknown as { cspViolations: string[] }).cspViolations,
    )
}

test.describe("Security headers", () => {
  test("pages carry a content policy whose nonce is on every inline script", async ({
    request,
  }) => {
    const response = await request.get("/")
    const headers = response.headers()

    const csp = defined(
      headers["content-security-policy"],
      "the content-security-policy header",
    )
    const nonce = csp.match(/'nonce-([^']+)'/)?.[1]
    expect(nonce).toBeTruthy()
    expect(csp).toContain("frame-ancestors 'none'")
    expect(headers["x-frame-options"]).toBe("DENY")
    expect(headers["x-content-type-options"]).toBe("nosniff")
    expect(headers["strict-transport-security"]).toContain("max-age=")

    const html = await response.text()
    const inlineScripts = html.match(/<script(?![^>]*\ssrc=)[^>]*>/g) ?? []
    expect(inlineScripts.length).toBeGreaterThan(0)
    for (const tag of inlineScripts) {
      expect(tag).toContain(`nonce="${nonce}"`)
    }
  })

  test("a fresh nonce is used for every response", async ({ request }) => {
    const nonceOf = async () =>
      (await request.get("/")).headers()["content-security-policy"]
    expect(await nonceOf()).not.toBe(await nonceOf())
  })

  test("static files are protected too", async ({ request }) => {
    const response = await request.get("/img/msb-cube.png")
    expect(response.status()).toBe(200)
    expect(response.headers()["x-content-type-options"]).toBe("nosniff")
    expect(response.headers()["x-frame-options"]).toBe("DENY")
  })

  test("nothing on the main pages is blocked by the policy", async ({
    authenticatedPage: page,
  }) => {
    const violations = await watchPolicyViolations(page)

    // goto waits for the load event, so anything blocked is reported by then
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await page.goto("/items")
    await expect(page).toHaveTitle(/Items/)
    await page.goto(await seededItemPage("Bohrmaschine Makita"))
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    await page.goto("/locations")
    await expect(
      page.getByRole("button", { name: "Werkstatt", exact: true }),
    ).toBeVisible()
    await page.goto("/labels")
    await expect(
      page.getByRole("heading", { name: "Etiketten drucken" }),
    ).toBeVisible()

    expect(await violations()).toEqual([])
  })
})
