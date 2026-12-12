/** A point or box in percent of a frame */
export type Percent = { x: number; y: number }
export type Box = { left: number; top: number; width: number; height: number }

/**
 * Fills a frame with a photo, cropping it so the marker sits as close to the
 * middle as the photo allows (UX-044). All values in percent: the marker of
 * the photo, the photo's box and the marker's place in the frame
 */
export function cropAround(
  photoAspect: number,
  frameAspect: number,
  marker: Percent = { x: 50, y: 50 },
): { photo: Box; marker: Percent } {
  // The photo covers the frame; the side that sticks out is cut
  const width = Math.max(1, photoAspect / frameAspect)
  const height = Math.max(1, frameAspect / photoAspect)
  const offset = (size: number, at: number) =>
    Math.min(0, Math.max(1 - size, 0.5 - (at / 100) * size))
  const left = offset(width, marker.x)
  const top = offset(height, marker.y)
  return {
    photo: {
      left: left * 100,
      top: top * 100,
      width: width * 100,
      height: height * 100,
    },
    marker: {
      x: (left + (marker.x / 100) * width) * 100,
      y: (top + (marker.y / 100) * height) * 100,
    },
  }
}
