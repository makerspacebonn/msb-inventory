import { expect, test } from "../fixtures/auth.fixture"

// The header logo is one link to the home page, cube and text (UX-084)

test("the whole logo leads home and its text doesn't get selected", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto("/items")
  const logo = page
    .getByRole("banner")
    .getByRole("link", { name: "MakerSpace Bonn" })
  const box = await logo.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return
  // Near the end of "MakerSpace Bonn", far from the cube
  const x = box.x + box.width - 10
  const y = box.y + box.height / 2
  await page.mouse.dblclick(x, y)
  await expect(page).toHaveURL(/\/$/)
  expect(await page.evaluate(() => getSelection()?.toString() ?? "")).toBe("")
  await page.goto("/items")
  await page.mouse.move(x, y)
  await expect(logo).toHaveCSS("cursor", "pointer")
})
