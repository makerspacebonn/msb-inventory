// The steps of replacing a location's image, and what each step shows,
// without the screen: the new photo, points that match on both images,
// and a check of where the markers go

import {
  buildReview,
  type ReviewMarker,
  type ReviewSource,
} from "./markerReview"
import {
  createMarkerTransform,
  type Point,
  type PointPair,
  type TransformProblem,
} from "./markerTransform"

export type ReplaceImageStep =
  | { kind: "photo" }
  | { kind: "points" }
  /** `byHand`: markers start at their old positions, not calculated ones */
  | { kind: "check"; byHand: boolean }

export type ReplaceImageState = {
  step: ReplaceImageStep
  /** The new photo as a data URL; empty until one is chosen */
  newImage: string
  pairs: PointPair[]
  /** The spot tapped on the old image, waiting for its match on the new one */
  pending: Point | null
}

export type ReplaceImageAction =
  | { type: "choose-image"; image: string }
  | { type: "to-points" }
  | { type: "tap-old"; at: Point }
  | { type: "tap-new"; at: Point }
  | { type: "undo-point" }
  | { type: "to-check"; byHand: boolean }
  | { type: "back" }

export const startReplaceImage: ReplaceImageState = {
  step: { kind: "photo" },
  newImage: "",
  pairs: [],
  pending: null,
}

function previousStep(step: ReplaceImageStep): ReplaceImageStep {
  switch (step.kind) {
    case "photo":
      return step
    case "points":
      return { kind: "photo" }
    case "check":
      return { kind: "points" }
    default:
      return step satisfies never
  }
}

/** Photo, points and pending point are kept when going back and forth */
export function replaceImageReducer(
  state: ReplaceImageState,
  action: ReplaceImageAction,
): ReplaceImageState {
  switch (action.type) {
    case "choose-image":
      return { ...state, newImage: action.image }
    case "to-points":
      return { ...state, step: { kind: "points" } }
    case "tap-old":
      return { ...state, pending: action.at }
    case "tap-new":
      if (!state.pending) return state
      return {
        ...state,
        pairs: [...state.pairs, { from: state.pending, to: action.at }],
        pending: null,
      }
    case "undo-point":
      return state.pending
        ? { ...state, pending: null }
        : { ...state, pairs: state.pairs.slice(0, -1) }
    case "to-check":
      return { ...state, step: { kind: "check", byHand: action.byHand } }
    case "back":
      return { ...state, step: previousStep(state.step) }
    default:
      return action satisfies never
  }
}

export const STEP_COUNT = 3

export function stepHeading(step: ReplaceImageStep): {
  number: number
  name: string
} {
  switch (step.kind) {
    case "photo":
      return { number: 1, name: "Neues Foto" }
    case "points":
      return { number: 2, name: "Gleiche Stellen markieren" }
    case "check":
      return { number: 3, name: "Marker prüfen" }
    default:
      return step satisfies never
  }
}

// Four points near the corners are what the calculation works best with
const POINT_HINTS = ["oben links", "oben rechts", "unten rechts", "unten links"]
export const RECOMMENDED_POINTS = POINT_HINTS.length

const PROBLEMS: Record<Exclude<TransformProblem, "too-few">, string> = {
  "too-close": "Zwei Punkte liegen fast an derselben Stelle.",
  "in-a-line": "Die Punkte liegen fast auf einer Linie.",
  mirrored:
    "Das ergibt ein gespiegeltes Bild. Wurden die Punkte in derselben Reihenfolge gesetzt?",
}

export type PointsGuidance = {
  /** The number the next point gets */
  number: number
  instruction: string
  /** Why the points don't work; null while they do or are too few */
  problem: string | null
  /** The points work, but more would be more exact */
  suggestMore: boolean
  canGoOn: boolean
  canUndo: boolean
}

/** What the points step says and allows, for the points set so far */
export function pointsGuidance(
  pairs: PointPair[],
  pending: Point | null,
): PointsGuidance {
  const result = createMarkerTransform(pairs)
  const number = pairs.length + 1
  const hint = POINT_HINTS[pairs.length]

  const instruction = pending
    ? `Tippe auf dieselbe Stelle im neuen Bild (Punkt ${number}).`
    : hint
      ? `Tippe im alten Bild auf eine gut erkennbare Stelle ${hint} (Punkt ${number}).`
      : "Du kannst weitere Punkte setzen oder weitergehen."

  return {
    number,
    instruction,
    problem:
      !result.ok && result.problem !== "too-few"
        ? PROBLEMS[result.problem]
        : null,
    suggestMore: result.ok && pairs.length < RECOMMENDED_POINTS && !pending,
    canGoOn: result.ok && !pending,
    canUndo: pairs.length > 0 || pending !== null,
  }
}

/** Where the check starts: calculated positions, or the old ones by hand */
export function startingReview(
  markers: ReviewSource[],
  pairs: PointPair[],
  byHand: boolean,
): ReviewMarker[] {
  const result = createMarkerTransform(pairs)
  return buildReview(markers, !byHand && result.ok ? result.transform : null)
}

/** Markers that are neither placed on the new image nor removed */
export function openMarkers(markers: ReviewMarker[]): ReviewMarker[] {
  return markers.filter((marker) => !marker.position && !marker.removed)
}

export type MarkerState = "placed" | "open" | "removed"

export function markerState(marker: ReviewMarker): MarkerState {
  if (marker.removed) return "removed"
  return marker.position ? "placed" : "open"
}

/** The warning about markers that don't fit the new image; null when none */
export function openMarkersNotice(
  open: ReviewMarker[],
): { title: string; hint: string } | null {
  if (open.length === 0) return null
  const labels = open.map((marker) => marker.label).join(", ")
  return open.length === 1
    ? {
        title: `1 Marker passt nicht auf das neue Bild: ${labels}`,
        hint: "Setze ihn im neuen Bild von Hand oder entferne ihn.",
      }
    : {
        title: `${open.length} Marker passen nicht auf das neue Bild: ${labels}`,
        hint: "Setze sie im neuen Bild von Hand oder entferne sie.",
      }
}
