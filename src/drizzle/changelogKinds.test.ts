import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import { CHANGE_TYPES, ENTITY_TYPES } from "./schema"

// ARCH-019: the database's checks on the changelog list the same kinds as
// the code, so a new kind can't be added in only one place
const schema = fs.readFileSync(path.join(__dirname, "schema.ts"), "utf8")

function checkedValues(name: string): string[] {
  const check = schema.match(
    new RegExp(`"${name}",\\s*sql\`[^\`]*IN \\(([^)]*)\\)`),
  )
  const values = check?.[1]
  if (values === undefined) throw new Error(`check ${name} not found`)
  return [...values.matchAll(/'([^']+)'/g)].map((m) => defined(m[1], "value"))
}

describe("changelog kinds", () => {
  it("the database accepts exactly the entity types the code knows", () => {
    expect(checkedValues("changelog_entity_type")).toEqual([...ENTITY_TYPES])
  })

  it("the database accepts exactly the change types the code knows", () => {
    expect(checkedValues("changelog_change_type")).toEqual([...CHANGE_TYPES])
  })
})
