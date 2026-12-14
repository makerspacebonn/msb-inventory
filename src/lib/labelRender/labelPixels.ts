/**
 * The RGBA pixels of a label bitmap (1 bit per pixel, a set bit is white,
 * rows packed into bytes from the left), for drawing it on a canvas
 */
export function labelPixels(
  bitmap: Uint8Array,
  widthPx: number,
  heightPx: number,
): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(widthPx * heightPx * 4)
  const bytesPerRow = widthPx / 8
  for (let y = 0; y < heightPx; y++) {
    for (let x = 0; x < widthPx; x++) {
      const white =
        ((bitmap[y * bytesPerRow + (x >> 3)] ?? 0) >> (7 - (x & 7))) & 1
      const i = (y * widthPx + x) * 4
      const v = white ? 255 : 0
      pixels[i] = v
      pixels[i + 1] = v
      pixels[i + 2] = v
      pixels[i + 3] = 255
    }
  }
  return pixels
}
