import { describe, expect, it } from "vitest"
import { pageSchema, searchTextSchema } from "./listLimits"

describe("pageSchema", () => {
  const schema = pageSchema(24)

  it("uses the list's own page size by default", () => {
    expect(schema.parse({ page: 2 })).toEqual({ page: 2, pageSize: 24 })
  })

  it.each([
    { page: 1, pageSize: 101 },
    { page: 1, pageSize: 0 },
    { page: 1, pageSize: Number.POSITIVE_INFINITY },
    { page: 0 },
    { page: 1.5 },
    { page: "1" },
  ])("refuses %j", (input) =>
    expect(schema.safeParse(input).success).toBe(false),
  )
})

describe("searchTextSchema", () => {
  it("cuts an overlong text", () => {
    expect(searchTextSchema.parse("x".repeat(10_000))).toHaveLength(500)
  })
})
