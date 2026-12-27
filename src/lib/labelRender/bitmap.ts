// The label's pixels: 1 bit each, 0 is black (see labelBitmap.ts)
// The ends of the label (first and last rows) don't print reliably; the
// firmware keeps 10 px there (LabelPrinter-esp docs/reference, 2026-12-03)
export const END_MARGIN = 10

export class Bitmap {
  readonly bytesPerRow: number
  readonly data: Uint8Array

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.bytesPerRow = width / 8
    this.data = new Uint8Array(this.bytesPerRow * height).fill(0xff)
  }

  setBlack(x: number, y: number) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return
    const i = y * this.bytesPerRow + (x >> 3)
    const byte = this.data[i]
    if (byte === undefined) return
    this.data[i] = byte & ~(0x80 >> (x & 7))
  }

  fillRect(x: number, y: number, w: number, h: number) {
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++) this.setBlack(x + dx, y + dy)
  }
}
