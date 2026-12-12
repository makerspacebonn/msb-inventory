/**
 * Zooming a photo in a full-screen viewer (UX-045). All positions are in
 * screen pixels relative to the middle of the stage; the photo is fitted
 * into the stage at scale 1 and moved by `x`, `y` when zoomed
 */
export type Size = { width: number; height: number }
export type Point = { x: number; y: number }
export type View = { scale: number; x: number; y: number }

export const MIN_SCALE = 1
export const MAX_SCALE = 5
/** One press of + or −; a double tap zooms to DOUBLE_TAP_SCALE */
export const STEP = 1.6
export const DOUBLE_TAP_SCALE = 2.5

export const FITTED: View = { scale: 1, x: 0, y: 0 }

/** Zoomed in noticeably; pinching back rarely lands on exactly 1 */
export function isZoomed(view: View): boolean {
  return view.scale > 1.01
}

/** The photo's size when it fits into the stage as a whole */
export function fitInto(aspect: number, stage: Size): Size {
  return aspect > stage.width / stage.height
    ? { width: stage.width, height: stage.width / aspect }
    : { width: stage.height * aspect, height: stage.height }
}

/** Keeps the scale in bounds and the photo covering as much as it can */
export function clampView(view: View, fitted: Size, stage: Size): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale))
  const limit = (photo: number, room: number, at: number) => {
    const max = Math.max(0, (photo * scale - room) / 2)
    return Math.min(max, Math.max(-max, at)) + 0
  }
  return {
    scale,
    x: limit(fitted.width, stage.width, view.x),
    y: limit(fitted.height, stage.height, view.y),
  }
}

/** Zooms to `scale`, keeping the part of the photo under `at` in place */
export function zoomAt(
  view: View,
  scale: number,
  at: Point,
  fitted: Size,
  stage: Size,
): View {
  const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
  const ratio = next / view.scale
  return clampView(
    {
      scale: next,
      x: at.x - (at.x - view.x) * ratio,
      y: at.y - (at.y - view.y) * ratio,
    },
    fitted,
    stage,
  )
}

/** Zooms to `scale` with the marker (percent of the photo) in the middle */
export function zoomTo(
  marker: Point,
  scale: number,
  fitted: Size,
  stage: Size,
): View {
  return clampView(
    {
      scale,
      x: -(marker.x / 100 - 0.5) * fitted.width * scale,
      y: -(marker.y / 100 - 0.5) * fitted.height * scale,
    },
    fitted,
    stage,
  )
}

/** Moves a zoomed photo by a finger's way */
export function panBy(view: View, by: Point, fitted: Size, stage: Size): View {
  return clampView(
    { ...view, x: view.x + by.x, y: view.y + by.y },
    fitted,
    stage,
  )
}

/** Where a marker (percent of the photo) is on screen */
export function onScreen(marker: Point, view: View, fitted: Size): Point {
  return {
    x: view.x + (marker.x / 100 - 0.5) * fitted.width * view.scale,
    y: view.y + (marker.y / 100 - 0.5) * fitted.height * view.scale,
  }
}
