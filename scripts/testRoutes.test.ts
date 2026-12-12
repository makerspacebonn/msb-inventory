import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// SEC-009: routes only the tests need would be in the production app, behind
// nothing but a setting. Tests set up their data in the database instead
// (e2e/fixtures/database.ts)

const ROUTES = path.join(__dirname, "../src/routes")

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) return routeFiles(file)
    return /\.tsx?$/.test(entry.name) && !entry.name.includes(".test.")
      ? [path.relative(ROUTES, file)]
      : []
  })
}

describe("routes", () => {
  it("finds the routes", () => {
    expect(routeFiles(ROUTES).length).toBeGreaterThan(20)
  })

  it("include none made for tests", () => {
    expect(routeFiles(ROUTES).filter((file) => /e2e/i.test(file))).toEqual([])
  })

  it("aren't switched on by a test setting", () => {
    const switched = routeFiles(ROUTES).filter((file) =>
      /E2E_|NODE_ENV\s*[!=]==?\s*["']test["']/.test(
        fs.readFileSync(path.join(ROUTES, file), "utf8"),
      ),
    )
    expect(switched).toEqual([])
  })
})
