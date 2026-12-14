import path from "node:path"
import { type ImageSize, isImageFolder } from "@/src/lib/imageUrls"

/** How each size is encoded and where its resized copies are cached */
export const SIZE_CONFIG: Record<
  ImageSize,
  { quality: number; cacheSubDir: string }
> = {
  full: { quality: 80, cacheSubDir: "default" },
  s: { quality: 60, cacheSubDir: "small" },
  m: { quality: 75, cacheSubDir: "medium" },
}

const IMAGE_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
}

/**
 * The Content-Type for a file directly inside an image folder, or null when
 * the path is anything else and must not be served
 */
export function imageContentType(relativePath: string): string | null {
  const [folder, fileName, ...rest] = relativePath.split(path.sep)
  if (rest.length > 0 || !folder || !fileName || !isImageFolder(folder))
    return null
  const extension = path.extname(fileName).slice(1).toLowerCase()
  return IMAGE_TYPES[extension] ?? null
}

/** Whether the path (relative to the save path) is a location photo */
export function isLocationImage(relativePath: string): boolean {
  return relativePath.startsWith(`locations${path.sep}`)
}

/**
 * Response headers for a served image. Location photos show where things
 * are, which visitors may be kept from seeing (PRIV-009); no shared cache
 * may keep them either
 */
export function imageHeaders(
  contentType: string,
  ofLocation: boolean,
): Record<string, string> {
  return {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": ofLocation
      ? "private, max-age=86400"
      : "public, max-age=31536000",
  }
}

/**
 * Where the resized copy of an image is cached. Built from the resolved
 * relative path: a raw splat with ".." would put the cache file in a stray
 * folder, and one image would get many entries
 */
export function resizedCachePath(
  cacheRoot: string,
  size: ImageSize,
  relativePath: string,
): string {
  return path.join(cacheRoot, SIZE_CONFIG[size].cacheSubDir, relativePath)
}

/** Whether an image with these dimensions is larger than `maxSide` */
export function exceedsSide(
  dimensions: { width?: number; height?: number },
  maxSide: number,
): boolean {
  return (
    (dimensions.width !== undefined && dimensions.width > maxSide) ||
    (dimensions.height !== undefined && dimensions.height > maxSide)
  )
}
