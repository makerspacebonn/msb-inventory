import { expect, test } from "../fixtures/auth.fixture"

// An item id beyond Postgres' integer range passes the route's checks and
// fails in the database, so this page load hits an unexpected server error
const FAILING_ITEM_PAGE = "/i/99999999999"

test.describe("Unexpected server errors", () => {
  test("reach visitors without technical details", async ({ request }) => {
    const response = await request.get(FAILING_ITEM_PAGE)
    const body = await response.text()

    // The general error is what's sent ...
    expect(body).toContain('code:"INTERNAL"')
    expect(body).toMatch(/errorId:"[0-9A-Z]{4}-[0-9A-Z]{4}"/)
    // ... and nothing of the database error or the server's files
    expect(body).not.toMatch(/Failed query|select "|out of range|params:/i)
    expect(body).not.toMatch(/\/app\/src\/|node_modules/)
  })

  test("show a general message with the id they were logged under", async ({
    page,
  }) => {
    await page.goto(FAILING_ITEM_PAGE)

    await expect(
      page.getByRole("heading", { name: "Etwas ist schiefgelaufen." }),
    ).toBeVisible()
    await expect(
      page.getByText(
        /^Der Fehler wurde unter der ID [0-9A-Z]{4}-[0-9A-Z]{4} protokolliert\. Bitte gib diese ID an einen Admin weiter\.$/,
      ),
    ).toBeVisible()
  })
})
