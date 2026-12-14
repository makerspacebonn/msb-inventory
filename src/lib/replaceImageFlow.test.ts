import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import type { ReviewMarker, ReviewSource } from "./markerReview"
import type { PointPair } from "./markerTransform"
import {
  markerState,
  openMarkers,
  openMarkersNotice,
  pointsGuidance,
  type ReplaceImageAction,
  type ReplaceImageState,
  replaceImageReducer,
  startingReview,
  startReplaceImage,
  stepHeading,
} from "./replaceImageFlow"

function aState(overrides: Partial<ReplaceImageState> = {}): ReplaceImageState {
  return { ...startReplaceImage, newImage: "data:new", ...overrides }
}

function aMarker(overrides: Partial<ReviewMarker> = {}): ReviewMarker {
  return {
    key: "i1",
    kind: "item",
    id: 1,
    label: "Bohrer",
    old: { x: 10, y: 10 },
    position: { x: 20, y: 20 },
    removed: false,
    ...overrides,
  }
}

const pair = (fx: number, fy: number, tx = fx, ty = fy): PointPair => ({
  from: { x: fx, y: fy },
  to: { x: tx, y: ty },
})
// Moved 10% to the right: a transform that works
const shifted = [
  pair(10, 10, 20, 10),
  pair(80, 10, 90, 10),
  pair(10, 80, 20, 80),
]
const oldSpot = { x: 30, y: 40 }
const newSpot = { x: 35, y: 45 }

const run = (state: ReplaceImageState, ...actions: ReplaceImageAction[]) =>
  actions.reduce(replaceImageReducer, state)

describe("replaceImageReducer: moving between steps", () => {
  it.each<[string, ReplaceImageState, ReplaceImageAction, string]>([
    ["photo, next", aState(), { type: "to-points" }, "points"],
    [
      "points, calculated",
      aState({ step: { kind: "points" } }),
      { type: "to-check", byHand: false },
      "check",
    ],
    [
      "points, by hand",
      aState({ step: { kind: "points" } }),
      { type: "to-check", byHand: true },
      "check",
    ],
    [
      "points, back",
      aState({ step: { kind: "points" } }),
      { type: "back" },
      "photo",
    ],
    [
      "check, back",
      aState({ step: { kind: "check", byHand: true } }),
      { type: "back" },
      "points",
    ],
    ["photo, back stays", aState(), { type: "back" }, "photo"],
  ])("%s", (_, state, action, next) => {
    expect(replaceImageReducer(state, action).step.kind).toBe(next)
  })

  it("remembers whether the markers are set by hand", () => {
    const points = aState({ step: { kind: "points" } })
    expect(run(points, { type: "to-check", byHand: true }).step).toEqual({
      kind: "check",
      byHand: true,
    })
    expect(run(points, { type: "to-check", byHand: false }).step).toEqual({
      kind: "check",
      byHand: false,
    })
  })

  it("keeps photo, points and the pending point when going back and forth", () => {
    const state = aState({
      step: { kind: "points" },
      pairs: shifted,
      pending: oldSpot,
    })
    const again = run(
      state,
      { type: "back" },
      { type: "to-points" },
      { type: "to-check", byHand: true },
      { type: "back" },
    )
    expect(again).toEqual(state)
  })

  it("starts at the photo, without an image or points", () => {
    expect(startReplaceImage).toEqual({
      step: { kind: "photo" },
      newImage: "",
      pairs: [],
      pending: null,
    })
  })

  it("takes the chosen photo", () => {
    expect(
      run(startReplaceImage, { type: "choose-image", image: "data:x" })
        .newImage,
    ).toBe("data:x")
  })
})

describe("replaceImageReducer: setting points", () => {
  it("pairs a spot on the old image with the next tap on the new one", () => {
    const state = run(
      aState({ step: { kind: "points" } }),
      { type: "tap-old", at: oldSpot },
      { type: "tap-new", at: newSpot },
    )
    expect(state.pairs).toEqual([{ from: oldSpot, to: newSpot }])
    expect(state.pending).toBeNull()
  })

  it("ignores a tap on the new image while no old spot waits", () => {
    const state = aState({ step: { kind: "points" }, pairs: shifted })
    expect(run(state, { type: "tap-new", at: newSpot })).toBe(state)
  })

  it("undoes the pending spot first, then the last pair", () => {
    const state = aState({ pairs: shifted, pending: oldSpot })
    const once = run(state, { type: "undo-point" })
    expect(once.pending).toBeNull()
    expect(once.pairs).toEqual(shifted)
    expect(run(once, { type: "undo-point" }).pairs).toEqual(shifted.slice(0, 2))
  })

  it("undoing with nothing set changes nothing", () => {
    expect(run(aState(), { type: "undo-point" })).toEqual(aState())
  })
})

describe("stepHeading", () => {
  it.each([
    [{ kind: "photo" } as const, 1, "Neues Foto"],
    [{ kind: "points" } as const, 2, "Gleiche Stellen markieren"],
    [{ kind: "check", byHand: false } as const, 3, "Marker prüfen"],
    [{ kind: "check", byHand: true } as const, 3, "Marker prüfen"],
  ])("%o is step %i: %s", (step, number, name) => {
    expect(stepHeading(step)).toEqual({ number, name })
  })
})

describe("pointsGuidance", () => {
  it.each<[string, PointPair[], boolean, string]>([
    [
      "first point",
      [],
      false,
      "Tippe im alten Bild auf eine gut erkennbare Stelle oben links (Punkt 1).",
    ],
    [
      "second point",
      [pair(10, 10)],
      false,
      "Tippe im alten Bild auf eine gut erkennbare Stelle oben rechts (Punkt 2).",
    ],
    [
      "fourth point",
      shifted,
      false,
      "Tippe im alten Bild auf eine gut erkennbare Stelle unten links (Punkt 4).",
    ],
    [
      "after four",
      [...shifted, pair(80, 80, 90, 80)],
      false,
      "Du kannst weitere Punkte setzen oder weitergehen.",
    ],
    [
      "match pending",
      [pair(10, 10)],
      true,
      "Tippe auf dieselbe Stelle im neuen Bild (Punkt 2).",
    ],
  ])("instruction: %s", (_, pairs, isPending, instruction) => {
    const guidance = pointsGuidance(pairs, isPending ? oldSpot : null)
    expect(guidance.instruction).toBe(instruction)
    expect(guidance.number).toBe(pairs.length + 1)
  })

  it("names the problem with the points, but not 'too few'", () => {
    expect(
      pointsGuidance([pair(10, 10), pair(80, 10)], null).problem,
    ).toBeNull()
    expect(
      pointsGuidance([pair(10, 10), pair(11, 10), pair(10, 80)], null).problem,
    ).toBe("Zwei Punkte liegen fast an derselben Stelle.")
    expect(
      pointsGuidance([pair(10, 10), pair(50, 11), pair(90, 10)], null).problem,
    ).toBe("Die Punkte liegen fast auf einer Linie.")
    const mirrored = [
      pair(10, 10, 90, 10),
      pair(80, 10, 20, 10),
      pair(10, 80, 90, 80),
    ]
    expect(pointsGuidance(mirrored, null).problem).toMatch(/gespiegeltes Bild/)
  })

  it.each<[string, PointPair[], boolean, boolean, boolean, boolean]>([
    // name, pairs, pending, canGoOn, canUndo, suggestMore
    ["nothing set", [], false, false, false, false],
    ["only pending", [], true, false, true, false],
    ["too few", [pair(10, 10)], false, false, true, false],
    ["three that work", shifted, false, true, true, true],
    ["three that work, one pending", shifted, true, false, true, false],
    [
      "four that work",
      [...shifted, pair(80, 80, 90, 80)],
      false,
      true,
      true,
      false,
    ],
  ])("%s", (_, pairs, isPending, canGoOn, canUndo, suggestMore) => {
    expect(pointsGuidance(pairs, isPending ? oldSpot : null)).toMatchObject({
      canGoOn,
      canUndo,
      suggestMore,
    })
  })
})

describe("startingReview", () => {
  const drill: ReviewSource = {
    key: "i7",
    kind: "item",
    id: 7,
    label: "Bohrer",
    x: 50,
    y: 50,
  }

  it("calculates the new positions from the points", () => {
    expect(
      defined(startingReview([drill], shifted, false)[0], "marker").position,
    ).toEqual({
      x: 60,
      y: 50,
    })
  })

  it("starts at the old positions by hand, or when the points don't work", () => {
    expect(
      defined(startingReview([drill], shifted, true)[0], "marker").position,
    ).toEqual({
      x: 50,
      y: 50,
    })
    expect(
      defined(startingReview([drill], [], false)[0], "marker").position,
    ).toEqual({
      x: 50,
      y: 50,
    })
  })
})

describe("markers during the check", () => {
  const placed = aMarker({ key: "a" })
  const open = aMarker({ key: "b", label: "Säge", position: null })
  const removed = aMarker({ key: "c", position: null, removed: true })

  it.each([
    [placed, "placed"],
    [open, "open"],
    [removed, "removed"],
  ])("%o is %s", (marker, state) => {
    expect(markerState(marker)).toBe(state)
  })

  it("lists the markers still open", () => {
    expect(openMarkers([placed, open, removed])).toEqual([open])
  })

  it.each<[ReviewMarker[], ReturnType<typeof openMarkersNotice>]>([
    [[], null],
    [
      [open],
      {
        title: "1 Marker passt nicht auf das neue Bild: Säge",
        hint: "Setze ihn im neuen Bild von Hand oder entferne ihn.",
      },
    ],
    [
      [open, aMarker({ key: "d", label: "Zange", position: null })],
      {
        title: "2 Marker passen nicht auf das neue Bild: Säge, Zange",
        hint: "Setze sie im neuen Bild von Hand oder entferne sie.",
      },
    ],
  ])("warns about %#", (markers, notice) => {
    expect(openMarkersNotice(markers)).toEqual(notice)
  })
})
