import { describe, expect, it } from "vitest"
import {
  applySliderKey,
  preventsDefault,
  type SliderKeyAction,
  sliderKeyAction,
} from "./sliderKeys"

/** The chosen day after pressing a key, or "ignored" for other keys */
function press(key: string, current: number | null, last: number) {
  const action = sliderKeyAction(key)
  return action ? applySliderKey(action, current, last) : "ignored"
}

describe("slider keys", () => {
  it.each([
    ["ArrowLeft", 3, 9, 2],
    ["ArrowLeft", 0, 9, 0],
    ["ArrowLeft", null, 9, 8],
    ["ArrowRight", 3, 9, 4],
    ["ArrowRight", 9, 9, 9],
    ["ArrowRight", null, 9, 9],
    ["Home", 5, 9, 0],
    ["End", 5, 9, 9],
    ["Escape", 5, 9, null],
    ["Enter", 5, 9, "ignored"],
    ["a", null, 9, "ignored"],
  ] as const)("%s from %s of 0..%d gives %s", (key, current, last, next) => {
    expect(press(key, current, last)).toBe(next)
  })

  it.each<[SliderKeyAction, boolean]>([
    [{ kind: "step", by: -1 }, true],
    [{ kind: "step", by: 1 }, true],
    [{ kind: "first" }, true],
    [{ kind: "last" }, true],
    [{ kind: "clear" }, false],
  ])("%j prevents the default: %s", (action, prevents) => {
    expect(preventsDefault(action)).toBe(prevents)
  })
})
