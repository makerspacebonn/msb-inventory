/**
 * Longest side, in pixels, of an uploaded image. The largest view shows
 * images at about 512 CSS pixels; 1600 keeps them sharp up to 3x screens
 * while a full phone photo (4032 px) would make the save request too large.
 */
export const MAX_IMAGE_SIDE = 1600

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

/**
 * Longest a cropped image may be as a data URL. The production proxy
 * rejects requests over 1 MB with 413 (measured 2026-12-03: 900 KB passes,
 * 1100 KB doesn't); this leaves room for the other fields of the save.
 * How large a JPEG gets depends on the photo: at 1600 px a plain one is
 * ~20 KB, a shelf full of things can be over 1.5 MB
 */
export const MAX_IMAGE_DATA_URL_LENGTH = 600_000

export type EncodeStep = { maxSide: number; quality: number }

/** Tried in order until the image fits: first less quality, then fewer pixels */
export const ENCODE_STEPS: readonly EncodeStep[] = [
  { maxSide: MAX_IMAGE_SIDE, quality: IMAGE_QUALITY },
  { maxSide: MAX_IMAGE_SIDE, quality: 0.7 },
  { maxSide: 1280, quality: 0.7 },
  { maxSide: 1024, quality: 0.7 },
  { maxSide: 800, quality: 0.6 },
]

/**
 * Encodes with the first step whose result fits `MAX_IMAGE_DATA_URL_LENGTH`;
 * if none does, the last (smallest) result
 */
export function encodeWithinBudget(
  encode: (step: EncodeStep) => string,
): string {
  let result = ""
  for (const step of ENCODE_STEPS) {
    result = encode(step)
    if (result.length <= MAX_IMAGE_DATA_URL_LENGTH) return result
  }
  return result
}
