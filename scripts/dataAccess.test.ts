import { execSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// ARCH-019: the app reaches the database only through the data access layer
// (src/repositories). Transactions may be opened elsewhere, the queries in
// them are a repository's
const ROOT = path.join(__dirname, "..")

/** May query the database themselves, and why */
const ALLOWED = [
  /^src\/repositories\//,
  /^src\/drizzle\//,
  // better-auth runs its own queries through its Drizzle adapter
  /^src\/lib\/auth\.ts$/,
  // Tests set up and check what they need
  /\.test\.tsx?$/,
]

const QUERY =
  /\b(db|tx|database)\s*\.\s*(select|insert|update|delete|execute|query)\b/

const files = execSync("git ls-files src components", { cwd: ROOT })
  .toString()
  .split("\n")
  .filter((file) => /\.tsx?$/.test(file))
  .filter((file) => !ALLOWED.some((allowed) => allowed.test(file)))

describe("data access", () => {
  it("finds the app's files", () => {
    expect(files.length).toBeGreaterThan(50)
  })

  it("queries the database only in repositories", () => {
    const querying = files.filter((file) =>
      QUERY.test(fs.readFileSync(path.join(ROOT, file), "utf8")),
    )
    expect(querying).toEqual([])
  })
})
