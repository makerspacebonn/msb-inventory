/**
 * Longest side, in pixels, of an uploaded image. The largest view shows
 * images at about 512 CSS pixels; 1280 keeps them sharp on 2x-3x screens
 * while a full phone photo (4032 px) would make the save request too large.
 */
export const MAX_IMAGE_SIDE = 1280

/** JPEG quality for uploaded images (the browser default is 0.92) */
export const IMAGE_QUALITY = 0.85

/** Scales a size down so its longest side is at most `max`, never up */
export function fitWithin(
  size: { width: number; height: number },
  max = MAX_IMAGE_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(size.width, size.height))
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  }
}
