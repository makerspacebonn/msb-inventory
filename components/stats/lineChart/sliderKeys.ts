/** What a key does to the chosen day of the chart's slider */
export type SliderKeyAction =
  | { kind: "step"; by: -1 | 1 }
  | { kind: "first" }
  | { kind: "last" }
  | { kind: "clear" }

/** The action of a key; undefined for keys the slider leaves alone */
export function sliderKeyAction(key: string): SliderKeyAction | undefined {
  switch (key) {
    case "ArrowLeft":
      return { kind: "step", by: -1 }
    case "ArrowRight":
      return { kind: "step", by: 1 }
    case "Home":
      return { kind: "first" }
    case "End":
      return { kind: "last" }
    case "Escape":
      return { kind: "clear" }
    default:
      return undefined
  }
}

/**
 * The chosen day after the action; stepping starts at the last day when
 * none is chosen and stops at the first and last day
 */
export function applySliderKey(
  action: SliderKeyAction,
  current: number | null,
  last: number,
): number | null {
  switch (action.kind) {
    case "step":
      return Math.min(last, Math.max(0, (current ?? last) + action.by))
    case "first":
      return 0
    case "last":
      return last
    case "clear":
      return null
    default:
      return action satisfies never
  }
}

/** Every slider key but Escape replaces the key's default action */
export function preventsDefault(action: SliderKeyAction): boolean {
  return action.kind !== "clear"
}
