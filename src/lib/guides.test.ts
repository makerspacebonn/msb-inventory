import fs from "node:fs"
import { describe, expect, it } from "vitest"
import {
  GUIDE_IDS,
  guideFileType,
  isWatched,
  playingTime,
  unseenGuides,
  withSeen,
} from "./guides"

const unseen = (cookie?: string) => unseenGuides(cookie).map(({ id }) => id)

describe("seen guides", () => {
  it("offers all of them at first", () => {
    expect(unseen()).toEqual(GUIDE_IDS)
  })

  it("leaves out what was watched, one after the other", () => {
    const first = withSeen(undefined, ["einstellen"])
    expect(unseen(first)).toEqual(["nachbestellen", "ausleihen"])
    expect(unseen(withSeen(first, ["ausleihen"]))).toEqual(["nachbestellen"])
  })

  it("offers none once all are hidden", () => {
    expect(unseen(withSeen(undefined, GUIDE_IDS))).toEqual([])
  })

  it("ignores anything else in the cookie, and names each guide once", () => {
    expect(unseen("quatsch.ausleihen")).toEqual(["einstellen", "nachbestellen"])
    expect(withSeen("quatsch.ausleihen", ["ausleihen"])).toBe("ausleihen")
  })
})

describe("isWatched", () => {
  it.each([
    [10, 50, false],
    [45, 50, true],
    [0, Number.NaN, false],
  ])("%d of %d s: %s", (time, duration, watched) => {
    expect(isWatched(time, duration)).toBe(watched)
  })
})

it("writes the playing time as minutes and seconds", () => {
  expect(playingTime(49)).toBe("0:49")
  expect(playingTime(65)).toBe("1:05")
})

describe("guide files", () => {
  it.each([
    "secret.mp4",
    "../package.json",
    "ausleihen",
    "ausleihen.ts",
    "ausleihen.constructor",
    "ausleihen.mp4.txt",
  ])("%s is none", (name) => {
    expect(guideFileType(name)).toBeNull()
  })

  it.each(GUIDE_IDS)("%s is complete and has its layer in the image", (id) => {
    for (const kind of ["mp4", "jpg", "vtt"]) {
      expect(guideFileType(`${id}.${kind}`)).not.toBeNull()
      expect(fs.existsSync(`guides/${id}.${kind}`)).toBe(true)
    }
    expect(fs.readFileSync("Dockerfile", "utf8")).toContain(
      `COPY guides/${id}.* ./guides/`,
    )
  })
})
