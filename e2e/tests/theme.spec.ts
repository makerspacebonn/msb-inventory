import type { Page } from "@playwright/test"
import { expect, test } from "@playwright/test"

// Light or dark look (UX-032): the class `dark` on <html> switches the colours
const html = (page: Page) => page.locator("html")

async function chooseTheme(page: Page, label: "Auto" | "Hell" | "Dunkel") {
  await page.getByRole("button", { name: "Menü öffnen" }).click()
  const option = page
    .getByRole("group", { name: "Darstellung" })
    .getByRole("button", { name: label })
  await option.click()
  await expect(option).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Escape")
}

test.describe("Light and dark mode", () => {
  test("follows the device's setting by default", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/items")
    await expect(html(page)).toHaveClass(/\bdark\b/)

    await page.emulateMedia({ colorScheme: "light" })
    await expect(html(page)).not.toHaveClass(/\bdark\b/)
  })

  test("remembers the chosen look", async ({ page }) => {
    const hydrationErrors: string[] = []
    page.on("console", (message) => {
      if (message.type() === "error" && /hydrat/i.test(message.text()))
        hydrationErrors.push(message.text())
    })
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/items")

    await chooseTheme(page, "Hell")
    await expect(html(page)).not.toHaveClass(/\bdark\b/)
    await page.reload()
    await expect(html(page)).not.toHaveClass(/\bdark\b/)

    await chooseTheme(page, "Auto")
    await expect(html(page)).toHaveClass(/\bdark\b/)
    await page.reload()
    await expect(html(page)).toHaveClass(/\bdark\b/)

    expect(hydrationErrors).toEqual([])
  })
})
