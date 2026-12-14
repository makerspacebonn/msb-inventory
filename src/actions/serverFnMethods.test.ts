import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"

// Server functions use GET unless told otherwise, and browsers and proxies
// may repeat a GET on their own (OPS-005: several backups from one tap).
// So everything that isn't plainly reading has to use POST
const READS = /^(fetch|get|list|search|check)/

function serverFunctions() {
  const found: { name: string; method: string }[] = []
  for (const file of fs.readdirSync(__dirname)) {
    if (!file.endsWith("Actions.ts")) continue
    const source = fs.readFileSync(path.join(__dirname, file), "utf8")
    for (const match of source.matchAll(
      /export const (\w+) = createServerFn\(([^)]*)\)/g,
    )) {
      const [, name, options] = match
      found.push({
        name: defined(name, "name"),
        method: defined(options, "options").includes('"POST"') ? "POST" : "GET",
      })
    }
  }
  return found
}

describe("server functions", () => {
  it("finds the server functions", () => {
    expect(serverFunctions().length).toBeGreaterThan(20)
  })

  it("use POST for everything that changes data", () => {
    const changing = serverFunctions().filter((fn) => !READS.test(fn.name))
    expect(changing.filter((fn) => fn.method !== "POST")).toEqual([])
  })
})

// SEC-006: a hand-written validator like `(id: number) => id` only names a
// type; at runtime anything passes. Every server function checks its input
// with a schema through `input()` (src/lib/input.ts)
describe("server function input", () => {
  it("is checked with input(schema)", () => {
    const unchecked: string[] = []
    for (const file of fs.readdirSync(__dirname)) {
      if (!file.endsWith("Actions.ts")) continue
      const source = fs.readFileSync(path.join(__dirname, file), "utf8")
      for (const match of source.matchAll(/\.validator\(\s*([^\n]{0,40})/g)) {
        const validator = defined(match[1], "validator")
        if (!validator.startsWith("input(")) {
          unchecked.push(`${file}: .validator(${validator}`)
        }
      }
    }
    expect(unchecked).toEqual([])
  })
})

// Both checks above read src/actions only, so a server function elsewhere
// would escape them (found in the ARCH-012 review: two in the login page)
describe("server functions outside src/actions", () => {
  it("don't exist", () => {
    const root = path.join(__dirname, "../..")
    const found = ["src", "components"].flatMap((dir) =>
      fs
        .readdirSync(path.join(root, dir), {
          recursive: true,
          encoding: "utf8",
        })
        .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".test.ts"))
        .filter((file) => !(dir === "src" && file.startsWith("actions")))
        .filter((file) =>
          fs
            .readFileSync(path.join(root, dir, file), "utf8")
            .includes("createServerFn("),
        )
        .map((file) => `${dir}/${file}`),
    )
    expect(found).toEqual([])
  })
})

// ARCH-013: a failure throws an AppError, so every page handles it the same
// way; a "did not work" result would be easy to ignore
describe("server function failures", () => {
  it("are thrown, not returned as success: false", () => {
    const returned = fs
      .readdirSync(__dirname)
      .filter((file) => file.endsWith("Actions.ts"))
      .filter((file) =>
        /success:\s*(false|true)/.test(
          fs.readFileSync(path.join(__dirname, file), "utf8"),
        ),
      )
    expect(returned).toEqual([])
  })
})

// ARCH-014: a change and its changelog entry are written through
// src/repositories/tracked.ts, so no action builds the entry by hand. Undo
// logs its own changes, as part of reverting them
describe("changelog entries", () => {
  it("are written only through tracked changes and undo", () => {
    const byHand = fs
      .readdirSync(__dirname)
      .filter((file) => file.endsWith("Actions.ts"))
      .filter((file) => file !== "changelogActions.ts")
      .filter((file) =>
        fs
          .readFileSync(path.join(__dirname, file), "utf8")
          .includes("recordChange"),
      )
    expect(byHand).toEqual([])
  })
})
