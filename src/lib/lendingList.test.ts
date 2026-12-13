import { describe, expect, it } from "vitest"
import {
  lendingListParam,
  parseLendingList,
  parseLendingParam,
} from "./lendingList"

describe("the lending list (LEND-006)", () => {
  it.each([
    ["nothing", null, []],
    ["ids", "[3,7,12]", [3, 7, 12]],
    ["twice the same", "[3,3,7]", [3, 7]],
    ["no ids in it", '[0,-1,1.5,"4",null]', []],
    ["not a list", '{"id":3}', []],
    ["broken", "[3,", []],
  ])("parseLendingList: %s", (_, stored, ids) => {
    expect(parseLendingList(stored)).toEqual(ids)
  })

  it.each([
    ["a list", "3,7,12", [3, 7, 12]],
    ["one id the router made a number", 1585, [1585]],
    ["spaces and junk", " 3, x ,7,,3", [3, 7]],
    ["nothing", undefined, []],
  ])("parseLendingParam: %s", (_, param, ids) => {
    expect(parseLendingParam(param)).toEqual(ids)
  })

  it("round-trips through the address", () => {
    expect(parseLendingParam(lendingListParam([3, 7, 12]))).toEqual([3, 7, 12])
  })
})
