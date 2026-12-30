import type { Page } from "@playwright/test"
import { expect, test } from "../fixtures/auth.fixture"
import { PHONE } from "../fixtures/devices"
import { tooSmall } from "../fixtures/sizes"

// The how-to videos on their page and on the home page (UX-085)

const offered = (page: Page) =>
  page.getByRole("region", { name: "So geht’s", exact: true })

/** Playwright's Chromium can't play H.264, so the end is only announced */
async function watch(page: Page, title: string) {
  const saved = page.waitForResponse(
    (res) => res.request().method() === "POST" && res.ok(),
  )
  await page
    .getByRole("region", { name: title })
    .locator("video")
    .dispatchEvent("ended")
  await saved
}

test("visitors find the videos in the menu", async ({ page }) => {
  await page.goto("/")
  await page.getByRole("button", { name: "Menü öffnen" }).click()
  await page.getByRole("link", { name: "Anleitungen", exact: true }).click()
  await expect(
    page.getByRole("heading", { level: 1, name: "Anleitungen" }),
  ).toBeVisible()
  await expect(page.locator("video")).toHaveCount(3)
})

test("a watched video is no longer offered on the home page", async ({
  page,
}) => {
  await page.goto("/")
  await expect(offered(page).getByRole("listitem")).toHaveCount(3)
  await offered(page)
    .getByRole("link", { name: /Etwas einstellen/ })
    .click()
  await expect(page).toHaveURL(/\/guides#einstellen$/)
  await expect(
    page.getByRole("region", { name: "Etwas einstellen" }),
  ).toBeInViewport()
  await watch(page, "Etwas einstellen")

  await page.goto("/")
  await expect(offered(page).getByRole("listitem")).toHaveCount(2)
  await expect(offered(page)).not.toContainText("Etwas einstellen")
})

test("the videos can be hidden on the home page, and stay on their own", async ({
  page,
}) => {
  await page.goto("/")
  const saved = page.waitForResponse(
    (res) => res.request().method() === "POST" && res.ok(),
  )
  await page.getByRole("button", { name: "Anleitungen ausblenden" }).click()
  await expect(offered(page)).toHaveCount(0)
  await saved
  // Not even for a moment before the page script runs
  const served = await (await page.request.get("/")).text()
  expect(served).toContain("Neu im Space")
  expect(served).not.toContain("So geht’s")

  await page.goto("/guides")
  await expect(page.locator("video")).toHaveCount(3)
})

test("serves the files, videos also in parts", async ({ request }) => {
  const part = await request.get("/guides/ausleihen.mp4", {
    headers: { Range: "bytes=0-99" },
  })
  expect(part.status()).toBe(206)
  expect(part.headers()["content-type"]).toBe("video/mp4")
  expect(part.headers()["content-range"]).toMatch(/^bytes 0-99\/\d{6,}$/)
  expect((await part.body()).byteLength).toBe(100)

  for (const kind of ["mp4", "jpg", "vtt"]) {
    const whole = await request.get(`/guides/einstellen.${kind}`)
    expect(whole.status()).toBe(200)
    expect((await whole.body()).byteLength).toBeGreaterThan(500)
  }
  expect((await request.get("/guides/unbekannt.mp4")).status()).toBe(404)
})

test("fits a phone", async ({ page }) => {
  await page.setViewportSize(PHONE)
  await page.goto("/guides")
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375)
  expect(await tooSmall(page, "main")).toEqual([])
})
