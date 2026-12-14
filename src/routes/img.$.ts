import fs from "node:fs"
import path from "node:path"
import { createFileRoute } from "@tanstack/react-router"
import sharp from "sharp"
import {
  exceedsSide,
  imageContentType,
  imageHeaders,
  isLocationImage,
  resizedCachePath,
  SIZE_CONFIG,
} from "@/src/lib/imagePaths"
import { IMAGE_SIDES, type ImageSize, imageSizeFrom } from "@/src/lib/imageUrls"
import { resolveInside } from "@/src/lib/safePath"
import { savedFolder, serverConfig } from "@/src/lib/serverConfig"

/** An image file that may be served to this request */
interface ServableImage {
  originalPath: string
  /** Relative to the save path, built from the resolved path */
  relativePath: string
  headers: Record<string, string>
}

const notFound = () => new Response("Not found", { status: 404 })

/** Whether the request may see location photos (PRIV-009) */
async function seesLocationPhotos(headers: Headers): Promise<boolean> {
  const { sessionAccess } = await import("@/src/lib/sessionAccess")
  const { seesLocations } = await import("@/src/lib/locationAccess")
  return seesLocations((await sessionAccess(headers)).isLoggedIn)
}

/**
 * The image file the splat points to, or null when it lies outside the save
 * path, is not a file, not an image in an image folder, or a location photo
 * this request may not see
 */
async function findServableImage(
  splat: string | undefined,
  requestHeaders: Headers,
): Promise<ServableImage | null> {
  if (!splat) return null
  const imageRootPath = serverConfig().savePath
  // The router has already decoded %2f / %2e, so the splat can hold "../"
  const originalPath = resolveInside(imageRootPath, splat)
  if (!originalPath || !fs.statSync(originalPath).isFile()) return null

  const relativePath = path.relative(
    fs.realpathSync(imageRootPath),
    originalPath,
  )
  const contentType = imageContentType(relativePath)
  if (!contentType) return null
  const ofLocation = isLocationImage(relativePath)
  if (ofLocation && !(await seesLocationPhotos(requestHeaders))) return null

  return {
    originalPath,
    relativePath,
    headers: imageHeaders(contentType, ofLocation),
  }
}

/** The cached copy when it is newer than the original, otherwise null */
async function readFreshCache(
  originalPath: string,
  cachePath: string,
): Promise<Buffer | null> {
  if (!fs.existsSync(cachePath)) return null
  const originalStat = fs.statSync(originalPath)
  const cacheStat = fs.statSync(cachePath)
  if (cacheStat.mtime <= originalStat.mtime) return null
  return fs.promises.readFile(cachePath)
}

/** The image shrunk to fit `maxSide` (never enlarged), re-encoded at `quality` */
async function resizeImage(
  originalPath: string,
  maxSide: number,
  quality: number,
): Promise<Buffer> {
  const image = sharp(originalPath)
  const metadata = await image.metadata()

  let resizedImage = image
  if (exceedsSide(metadata, maxSide)) {
    resizedImage = image.resize(maxSide, maxSide, {
      fit: "inside",
      withoutEnlargement: true,
    })
  }

  const format = metadata.format
  if (format === "jpeg") {
    resizedImage = resizedImage.jpeg({ quality })
  } else if (format === "png") {
    resizedImage = resizedImage.png({ quality })
  } else if (format === "webp") {
    resizedImage = resizedImage.webp({ quality })
  }
  return resizedImage.toBuffer()
}

/** The image in the given size, from the cache or freshly resized and cached */
async function getResizedImage(
  image: ServableImage,
  size: ImageSize,
): Promise<Buffer> {
  const cachePath = resizedCachePath(
    savedFolder(".cache"),
    size,
    image.relativePath,
  )
  fs.mkdirSync(path.dirname(cachePath), { recursive: true })

  const cached = await readFreshCache(image.originalPath, cachePath)
  if (cached) return cached

  const buffer = await resizeImage(
    image.originalPath,
    IMAGE_SIDES[size],
    SIZE_CONFIG[size].quality,
  )
  await fs.promises.writeFile(cachePath, buffer)
  return buffer
}

/** The resized image, or the original when it cannot be decoded */
async function imageBytes(
  image: ServableImage,
  size: ImageSize,
): Promise<Buffer> {
  try {
    return await getResizedImage(image, size)
  } catch {
    // Not decodable: send the original, still typed as an image
    return fs.promises.readFile(image.originalPath)
  }
}

export const Route = createFileRoute("/img/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const image = await findServableImage(params._splat, request.headers)
        if (!image) return notFound()

        const size = imageSizeFrom(
          new URL(request.url).searchParams.get("size"),
        )
        const bytes = await imageBytes(image, size)
        return new Response(new Uint8Array(bytes), { headers: image.headers })
      },
    },
  },
})
