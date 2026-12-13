import type { Page } from "@playwright/test"

/** On an item's page: picks an entry of the "Mehr" menu (UX-044) */
export async function chooseMore(page: Page, entry: string): Promise<void> {
  await page.getByRole("button", { name: "Mehr", exact: true }).click()
  await page
    .getByRole("dialog", { name: "Mehr" })
    .getByRole("button", { name: entry, exact: true })
    .click()
}
