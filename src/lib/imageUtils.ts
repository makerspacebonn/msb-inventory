import fs from "node:fs"
import path from "node:path"
import sharp from "sharp"
import { v7 as uuidv7 } from "uuid"
import { AppError } from "./errors"
import { shrinkImage } from "./imageShrink"
import { takeUpload } from "./usageLimits"

/** Subfolders of SAVE_PATH that hold uploaded images */
export type ImageFolder = "items" | "locations"

/** Image formats accepted for uploads, mapped to their file extension */
const ALLOWED_FORMATS: Record<string, string> = {
  jpeg: "jpg",
  png: "png",
  webp: "webp",
  gif: "gif",
}

/** The browser sends cropped photos of at most ~0.5 MB (`imageSize.ts`) */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024

/**
 * A small file can hold a huge image, which would take a lot of memory to
 * show or resize
 */
const MAX_UPLOAD_PIXELS = 25_000_000

const notAnImage = () =>
  new AppError(
    "INVALID_INPUT",
    "Das ist kein Bild, das die App lesen kann. Nimm ein JPEG, PNG, WebP oder GIF.",
  )

const tooLarge = () =>
  new AppError("TOO_LARGE", "Das Bild ist zu groß. Bitte nimm ein kleineres.")

/**
 * Reads an uploaded image from its base64 data URL. What it is comes from
 * its content, not from the type the sender claims, and so does the file
 * extension.
 */
export async function readImageUpload(
  dataUrl: string,
): Promise<{ extension: string; buffer: Buffer }> {
  // Base64 takes 4 characters for 3 bytes; checked before decoding
  if (dataUrl.length > MAX_UPLOAD_BYTES * (4 / 3) + 100) throw tooLarge()
  const base64 = dataUrl.match(/^data:image\/[a-z0-9.+-]+;base64,(.+)$/i)?.[1]
  if (!base64) throw notAnImage()
  const buffer = Buffer.from(base64, "base64")
  if (buffer.length > MAX_UPLOAD_BYTES) throw tooLarge()

  // The pixel limit is checked below, with a message of its own
  const image = await sharp(buffer, { limitInputPixels: false })
    .metadata()
    .catch(() => null)
  const extension = image?.format && ALLOWED_FORMATS[image.format]
  if (!image || !extension) throw notAnImage()
  if (image.width * image.height > MAX_UPLOAD_PIXELS) throw tooLarge()
  return { extension, buffer }
}

// Read at call time, so tests can point it at a temporary directory
function folderPath(folder: ImageFolder): string {
  return path.join(process.env.SAVE_PATH ?? "", folder)
}

/** Writes a person's uploaded base64 image to disk and returns its file name */
export async function storeImage(
  dataUrl: string,
  folder: ImageFolder,
  userId: string | null,
): Promise<string> {
  const upload = await readImageUpload(dataUrl)
  takeUpload(userId)
  const { extension } = upload
  const buffer = (await shrinkImage(upload.buffer)) ?? upload.buffer
  const dir = folderPath(folder)
  await fs.promises.mkdir(dir, { recursive: true })
  const fileName = `${uuidv7()}.${extension}`
  await fs.promises.writeFile(path.join(dir, fileName), buffer)
  return fileName
}
