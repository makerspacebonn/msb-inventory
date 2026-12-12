import fs from "node:fs"
import path from "node:path"
import sharp from "sharp"
import { IMAGE_QUALITY, MAX_IMAGE_SIDE } from "./imageSize"

/**
 * OPS-007: an image larger than the app shows (`MAX_IMAGE_SIDE`), scaled down
 * in its own format; null when it is small enough already or can't be shrunk
 * (GIFs would lose their animation). The browser shrinks photos before
 * uploading; this covers whatever else arrives, and older stored images.
 * Turned upright first, since the result has no EXIF data (and no location)
 */
export async function shrinkImage(buffer: Buffer): Promise<Buffer | null> {
  const image = sharp(buffer)
  const { width, height, format } = await image.metadata()
  // Turning doesn't change the longest side
  if (Math.max(width, height) <= MAX_IMAGE_SIDE) return null
  const quality = Math.round(IMAGE_QUALITY * 100)
  const resized = image
    .rotate()
    .resize(MAX_IMAGE_SIDE, MAX_IMAGE_SIDE, { fit: "inside" })
  switch (format) {
    case "jpeg":
      return resized.jpeg({ quality }).toBuffer()
    case "webp":
      return resized.webp({ quality }).toBuffer()
    case "png":
      return resized.png().toBuffer()
    default:
      return null
  }
}

export type ShrinkReport = {
  checked: number
  shrunk: number
  bytesBefore: number
  bytesAfter: number
}

/**
 * OPS-007: shrinks stored images larger than the app shows, in the given
 * folders. Without `apply` it only reports what would change. A file is
 * replaced under its own name (so nothing that refers to it changes), only
 * when the result is smaller, and atomically: a temporary file is written,
 * synced, then renamed over the old one.
 */
export async function shrinkStoredImages(
  folders: readonly string[],
  apply: boolean,
): Promise<ShrinkReport> {
  const report: ShrinkReport = {
    checked: 0,
    shrunk: 0,
    bytesBefore: 0,
    bytesAfter: 0,
  }
  for (const folder of folders) {
    if (!fs.existsSync(folder)) continue
    for (const entry of await fs.promises.readdir(folder, {
      withFileTypes: true,
    })) {
      if (!entry.isFile() || entry.name.startsWith(".")) continue
      const file = path.join(folder, entry.name)
      report.checked++
      const before = await fs.promises.readFile(file)
      const after = await shrinkImage(before).catch(() => null)
      if (!after || after.length >= before.length) continue
      report.shrunk++
      report.bytesBefore += before.length
      report.bytesAfter += after.length
      if (apply) await replaceAtomically(file, after)
    }
  }
  return report
}

async function replaceAtomically(file: string, content: Buffer) {
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.tmp`)
  const handle = await fs.promises.open(temporary, "w")
  try {
    await handle.writeFile(content)
    await handle.sync()
  } finally {
    await handle.close()
  }
  await fs.promises.rename(temporary, file)
}
