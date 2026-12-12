import { expect, it } from "vitest"
import { reviveItemDates } from "./itemDates"

it("turns an item's saved dates back into dates and keeps the rest", () => {
  const moment = "2026-12-06T20:30:00.000Z"
  expect(
    reviveItemDates({
      name: moment,
      createdAt: moment,
      missingSince: moment,
      usedUpSince: moment,
    }),
  ).toEqual({
    name: moment,
    createdAt: new Date(moment),
    missingSince: new Date(moment),
    usedUpSince: new Date(moment),
  })
  expect(reviveItemDates({ missingSince: null })).toEqual({
    missingSince: null,
  })
})
