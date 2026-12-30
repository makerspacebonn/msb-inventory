import { describe, expect, it } from "vitest"
import { byteRange } from "./byteRange"

describe("byteRange", () => {
  it.each([
    ["no header", null, null],
    ["Safari's first question", "bytes=0-1", { start: 0, end: 1 }],
    ["from a point on", "bytes=40-", { start: 40, end: 99 }],
    ["the last bytes", "bytes=-10", { start: 90, end: 99 }],
    ["more last bytes than there are", "bytes=-500", { start: 0, end: 99 }],
    ["an end beyond the file", "bytes=90-500", { start: 90, end: 99 }],
    ["a start beyond the file", "bytes=100-", "unsatisfiable"],
    ["the last zero bytes", "bytes=-0", "unsatisfiable"],
    ["an end before the start", "bytes=5-2", null],
    ["several parts", "bytes=0-1,5-6", null],
    ["another unit", "items=0-1", null],
    ["nothing", "bytes=-", null],
  ])("%s", (_, header, expected) => {
    expect(byteRange(header, 100)).toEqual(expected)
  })
})
