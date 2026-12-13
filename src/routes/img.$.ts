import fs from "node:fs"
import path from "node:path"
import { createFileRoute } from "@tanstack/react-router"
import sharp from "sharp"
import {
  IMAGE_SIDES,
  type ImageSize,
  imageSizeFrom,
  isImageFolder,
} from "@/src/lib/imageUrls"
import { resolveInside } from "@/src/lib/safePath"
import { savedFolder, serverConfig } from "@/src/lib/serverConfig"

/** How each size is encoded and where its resized copies are cached */
const SIZE_CONFIG: Record<ImageSize, { quality: number; cacheSubDir: string }> =
  {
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
function imageContentType(relativePath: string): string | null {
  const [folder, fileName, ...rest] = relativePath.split(path.sep)
  if (rest.length > 0 || !fileName || !isImageFolder(folder)) return null
  const extension = path.extname(fileName).slice(1).toLowerCase()
  return IMAGE_TYPES[extension] ?? null
}

async function getResizedImage(
  originalPath: string,
  cachePath: string,
  maxSize: number,
  quality: number,
): Promise<Buffer> {
  // Ensure cache directory exists
  const cacheFileDir = path.dirname(cachePath)
  if (!fs.existsSync(cacheFileDir)) {
    fs.mkdirSync(cacheFileDir, { recursive: true })
  }

  // Check if cached version exists and is newer than original
  if (fs.existsSync(cachePath)) {
    const originalStat = fs.statSync(originalPath)
    const cacheStat = fs.statSync(cachePath)
    if (cacheStat.mtime > originalStat.mtime) {
      return fs.promises.readFile(cachePath)
    }
  }

  // Resize and cache the image
  const image = sharp(originalPath)
  const metadata = await image.metadata()

  let resizedImage = image

  // Only resize if larger than maxSize
  if (
    (metadata.width && metadata.width > maxSize) ||
    (metadata.height && metadata.height > maxSize)
  ) {
    resizedImage = image.resize(maxSize, maxSize, {
      fit: "inside",
      withoutEnlargement: true,
    })
  }

  // Apply quality settings based on format
  const format = metadata.format
  if (format === "jpeg") {
    resizedImage = resizedImage.jpeg({ quality })
  } else if (format === "png") {
    resizedImage = resizedImage.png({ quality })
  } else if (format === "webp") {
    resizedImage = resizedImage.webp({ quality })
  }

  const buffer = await resizedImage.toBuffer()

  // Write to cache
  await fs.promises.writeFile(cachePath, buffer)

  return buffer
}

/** Whether the request may see location photos: members, or allowed visitors */
async function seesLocations(headers: Headers): Promise<boolean> {
  const { sessionAccess } = await import("@/src/lib/sessionAccess")
  if ((await sessionAccess(headers)).isLoggedIn) return true
  const { SettingsRepository } = await import(
    "@/src/repositories/SettingsRepository"
  )
  return (await new SettingsRepository().current()).visitorsSeeLocations
}

export const Route = createFileRoute("/img/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const imagePath = params._splat
        if (!imagePath) {
          return new Response("Not found", { status: 404 })
        }

        const imageRootPath = serverConfig().savePath
        // The router has already decoded %2f / %2e, so the splat can hold "../"
        const originalPath = resolveInside(imageRootPath, imagePath)
        if (!originalPath || !fs.statSync(originalPath).isFile()) {
          return new Response("Not found", { status: 404 })
        }

        // Built from the resolved path: a raw splat with ".." would put the
        // cache file in a stray folder, and one image would get many entries
        const relativePath = path.relative(
          fs.realpathSync(imageRootPath),
          originalPath,
        )
        const contentType = imageContentType(relativePath)
        if (!contentType) {
          return new Response("Not found", { status: 404 })
        }
        // Location photos show where things are, which visitors may be
        // kept from seeing (PRIV-009); no shared cache may keep them either
        const ofLocation = relativePath.startsWith(`locations${path.sep}`)
        if (ofLocation && !(await seesLocations(request.headers))) {
          return new Response("Not found", { status: 404 })
        }
        const headers = {
          "Content-Type": contentType,
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": ofLocation
            ? "private, max-age=86400"
            : "public, max-age=31536000",
        }

        // Parse size parameter from URL
        const url = new URL(request.url)
        const size = imageSizeFrom(url.searchParams.get("size"))
        const config = SIZE_CONFIG[size]
        const cachePath = path.join(
          savedFolder(".cache"),
          config.cacheSubDir,
          relativePath,
        )

        try {
          const buffer = await getResizedImage(
            originalPath,
            cachePath,
            IMAGE_SIDES[size],
            config.quality,
          )
          return new Response(new Uint8Array(buffer), { headers })
        } catch {
          // Not decodable: send the original, still typed as an image
          const original = await fs.promises.readFile(originalPath)
          return new Response(new Uint8Array(original), { headers })
        }
      },
    },
  },
})
