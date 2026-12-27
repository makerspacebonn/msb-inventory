import QRCode, { type QRCodeSegment } from "qrcode"
import type { Bitmap } from "./bitmap"

export type QrMatrix = {
  size: number
  isDark: (x: number, y: number) => boolean
}

const ALPHANUMERIC = /^[0-9A-Z $%*+\-./:]*$/

// Same choices as the firmware's encoder (ricmoo/qrcode): one segment in the
// tightest mode for the whole text, ECC level M, the smallest version from 3
export function makeQr(link: string): QrMatrix | null {
  const segment: QRCodeSegment = /^[0-9]*$/.test(link)
    ? { data: link, mode: "numeric" }
    : ALPHANUMERIC.test(link)
      ? { data: link, mode: "alphanumeric" }
      : // UTF-8 bytes, like the firmware, which encodes the raw string
        { data: new TextEncoder().encode(link), mode: "byte" }
  for (let version = 3; version <= 12; version++) {
    try {
      const qr = QRCode.create([segment], {
        version,
        errorCorrectionLevel: "M",
      })
      const { size, data } = qr.modules
      return { size, isDark: (x, y) => data[y * size + x] === 1 }
    } catch {
      // Doesn't fit this version, try the next one
    }
  }
  return null
}

export function drawQr(
  bmp: Bitmap,
  qr: QrMatrix,
  x: number,
  y: number,
  scale: number,
) {
  for (let qy = 0; qy < qr.size; qy++)
    for (let qx = 0; qx < qr.size; qx++)
      if (qr.isDark(qx, qy))
        bmp.fillRect(x + qx * scale, y + qy * scale, scale, scale)
}
