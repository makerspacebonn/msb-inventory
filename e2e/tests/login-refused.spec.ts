import { expect, test } from "../fixtures/auth.fixture"

// SEC-011: Kanidm sends a refused login back to the login page with a code

test("a login with another Kanidm identity is explained", async ({ page }) => {
  await page.goto("/login?error=unable_to_link_account")
  await expect(page.getByRole("alert")).toHaveText(
    "Dein Kanidm-Zugang gehört nicht zu dem Konto mit deiner E-Mail-Adresse. Bitte wende dich an einen Admin.",
  )
})

test("other codes show a general message, never the text from the address", async ({
  page,
}) => {
  await page.goto("/login?error=Ihr%20Konto%20wurde%20gesperrt")
  await expect(page.getByRole("alert")).toHaveText(
    "Die Anmeldung mit Kanidm hat nicht geklappt. Bitte versuch es noch einmal.",
  )
})
