/**
 * TanStack Start Production Server with Bun
 *
 * A high-performance production server for TanStack Start applications that
 * implements intelligent static asset loading with configurable memory management.
 *
 * Features:
 * - Hybrid loading strategy (preload small files, serve large files on-demand)
 * - Configurable file filtering with include/exclude patterns
 * - Memory-efficient response generation
 * - Production-ready caching headers
 *
 * Environment Variables:
 *
 * PORT (number)
 *   - Server port number
 *   - Default: 3000
 *
 * ASSET_PRELOAD_MAX_SIZE (number)
 *   - Maximum file size in bytes to preload into memory
 *   - Files larger than this will be served on-demand from disk
 *   - Default: 5242880 (5MB)
 *   - Example: ASSET_PRELOAD_MAX_SIZE=5242880 (5MB)
 *
 * ASSET_PRELOAD_INCLUDE_PATTERNS (string)
 *   - Comma-separated list of glob patterns for files to include
 *   - If specified, only matching files are eligible for preloading
 *   - Patterns are matched against filenames only, not full paths
 *   - Example: ASSET_PRELOAD_INCLUDE_PATTERNS="*.js,*.css,*.woff2"
 *
 * ASSET_PRELOAD_EXCLUDE_PATTERNS (string)
 *   - Comma-separated list of glob patterns for files to exclude
 *   - Applied after include patterns
 *   - Patterns are matched against filenames only, not full paths
 *   - Example: ASSET_PRELOAD_EXCLUDE_PATTERNS="*.map,*.txt"
 *
 * LOG_LEVEL (debug, info, warn or error)
 *   - The least important messages to log; debug also lists the static files
 *   - Default: info
 *
 * ASSET_PRELOAD_ENABLE_ETAG (boolean)
 *   - Enable ETag generation for preloaded assets
 *   - Default: true
 *   - Set to "false" to disable ETag support
 *
 * ASSET_PRELOAD_ENABLE_GZIP (boolean)
 *   - Enable Gzip compression for eligible assets
 *   - Default: true
 *   - Set to "false" to disable Gzip compression
 *
 * ASSET_PRELOAD_GZIP_MIN_SIZE (number)
 *   - Minimum file size in bytes required for Gzip compression
 *   - Files smaller than this will not be compressed
 *   - Default: 1024 (1KB)
 *
 * ASSET_PRELOAD_GZIP_MIME_TYPES (string)
 *   - Comma-separated list of MIME types eligible for Gzip compression
 *   - Supports partial matching for types ending with "/"
 *   - Default: text/,application/javascript,application/json,application/xml,image/svg+xml
 *
 * Usage:
 *   bun run server.ts
 */

import path from "node:path"
import { captureConsole, log } from "./src/lib/log"
import { newNonce, securityHeaders } from "./src/lib/securityHeaders"

// Configuration
const SERVER_PORT = Number(process.env.PORT ?? 3000)
const CLIENT_DIRECTORY = "./dist/client"
const SERVER_ENTRY_POINT = "./dist/server/server.js"

// What libraries print goes into the log too, and so do errors nobody caught:
// Bun would print them with the values of a failed query. It ends the process
// in both cases anyway, and Docker starts it again
captureConsole(log)
for (const event of ["uncaughtException", "unhandledRejection"] as const) {
  process.on(event, (error: unknown) => {
    log.error("Server stopped by an unexpected error", { error })
    process.exit(1)
  })
}

// Preloading configuration from environment variables
const MAX_PRELOAD_BYTES = Number(
  process.env.ASSET_PRELOAD_MAX_SIZE ?? 5 * 1024 * 1024, // 5MB default
)

// Include and exclude patterns (no defaults)
const INCLUDE_GLOBS = parseList(process.env.ASSET_PRELOAD_INCLUDE_PATTERNS)
const INCLUDE_PATTERNS = INCLUDE_GLOBS.map(convertGlobToRegExp)
const EXCLUDE_PATTERNS = parseList(
  process.env.ASSET_PRELOAD_EXCLUDE_PATTERNS,
).map(convertGlobToRegExp)

// Optional ETag feature
const ENABLE_ETAG = (process.env.ASSET_PRELOAD_ENABLE_ETAG ?? "true") === "true"

// Optional Gzip feature
const ENABLE_GZIP = (process.env.ASSET_PRELOAD_ENABLE_GZIP ?? "true") === "true"
const GZIP_MIN_BYTES = Number(process.env.ASSET_PRELOAD_GZIP_MIN_SIZE ?? 1024) // 1KB
const GZIP_TYPES = parseList(
  process.env.ASSET_PRELOAD_GZIP_MIME_TYPES ??
    "text/,application/javascript,application/json,application/xml,image/svg+xml",
)

type RouteHandler = (req: Request) => Response | Promise<Response>
type AppHandler = { fetch: (request: Request) => Response | Promise<Response> }

/** The trimmed, non-empty entries of a comma-separated environment value */
function parseList(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
}

/**
 * Convert a simple glob pattern to a regular expression
 * Supports * wildcard for matching any characters
 */
function convertGlobToRegExp(globPattern: string): RegExp {
  // Escape regex special chars except *, then replace * with .*
  const escapedPattern = globPattern
    .replace(/[-/\\^$+?.()|[\]{}]/g, "\\$&")
    .replace(/\*/g, ".*")
  return new RegExp(`^${escapedPattern}$`, "i")
}

/**
 * Compute ETag for a given data buffer
 */
function computeEtag(data: Uint8Array): string {
  const hash = Bun.hash(data)
  return `W/"${hash.toString(16)}-${data.byteLength.toString()}"`
}

/**
 * Metadata for preloaded static assets
 */
interface AssetMetadata {
  route: string
  size: number
  type: string
}

/**
 * In-memory asset with ETag and Gzip support
 */
interface InMemoryAsset {
  raw: Uint8Array
  gz?: Uint8Array
  etag?: string
  type: string
  immutable: boolean
  size: number
}

/**
 * Result of static asset preloading process
 */
interface PreloadResult {
  routes: Record<string, RouteHandler>
  loaded: AssetMetadata[]
  skipped: AssetMetadata[]
}

/**
 * Check if a file is eligible for preloading based on configured patterns
 */
function isFileEligibleForPreloading(relativePath: string): boolean {
  const fileName = relativePath.split(/[/\\]/).pop() ?? relativePath

  // If include patterns are specified, file must match at least one
  if (INCLUDE_PATTERNS.length > 0) {
    if (!INCLUDE_PATTERNS.some((pattern) => pattern.test(fileName))) {
      return false
    }
  }

  // If exclude patterns are specified, file must not match any
  if (EXCLUDE_PATTERNS.some((pattern) => pattern.test(fileName))) {
    return false
  }

  return true
}

/**
 * Check if a MIME type is compressible
 */
function isMimeTypeCompressible(mimeType: string): boolean {
  return GZIP_TYPES.some((type) =>
    type.endsWith("/") ? mimeType.startsWith(type) : mimeType === type,
  )
}

/**
 * Conditionally compress data based on size and MIME type
 */
function compressDataIfAppropriate(
  data: Uint8Array,
  mimeType: string,
): Uint8Array | undefined {
  if (!ENABLE_GZIP) return undefined
  if (data.byteLength < GZIP_MIN_BYTES) return undefined
  if (!isMimeTypeCompressible(mimeType)) return undefined
  try {
    return Bun.gzipSync(data.buffer as ArrayBuffer)
  } catch {
    return undefined
  }
}

/**
 * Create response handler function with ETag and Gzip support
 */
function createResponseHandler(
  asset: InMemoryAsset,
): (req: Request) => Response {
  return (req: Request) => {
    const headers: Record<string, string> = {
      "Content-Type": asset.type,
      "Cache-Control": asset.immutable
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600",
    }

    if (ENABLE_ETAG && asset.etag) {
      const ifNone = req.headers.get("if-none-match")
      if (ifNone && ifNone === asset.etag) {
        return new Response(null, {
          status: 304,
          headers: { ETag: asset.etag },
        })
      }
      headers.ETag = asset.etag
    }

    if (
      ENABLE_GZIP &&
      asset.gz &&
      req.headers.get("accept-encoding")?.includes("gzip")
    ) {
      headers["Content-Encoding"] = "gzip"
      headers["Content-Length"] = String(asset.gz.byteLength)
      const gzCopy = new Uint8Array(asset.gz)
      return new Response(gzCopy, { status: 200, headers })
    }

    headers["Content-Length"] = String(asset.raw.byteLength)
    const rawCopy = new Uint8Array(asset.raw)
    return new Response(rawCopy, { status: 200, headers })
  }
}

/**
 * Create composite glob pattern from include patterns
 */
function createCompositeGlobPattern(): Bun.Glob {
  const [only, ...more] = INCLUDE_GLOBS
  if (only === undefined) return new Bun.Glob("**/*")
  if (more.length === 0) return new Bun.Glob(only)
  return new Bun.Glob(`{${INCLUDE_GLOBS.join(",")}}`)
}

/**
 * A preloaded asset: kept in memory with ETag and Gzip support
 */
function createInMemoryAsset(bytes: Uint8Array, type: string): InMemoryAsset {
  return {
    raw: bytes,
    gz: compressDataIfAppropriate(bytes, type),
    etag: ENABLE_ETAG ? computeEtag(bytes) : undefined,
    type,
    immutable: true,
    size: bytes.byteLength,
  }
}

/**
 * Handler that reads a large or filtered file from disk on each request
 */
function createOnDemandHandler(filepath: string, type: string): RouteHandler {
  return () =>
    new Response(Bun.file(filepath), {
      headers: {
        "Content-Type": type,
        "Cache-Control": "public, max-age=3600",
      },
    })
}

/** The URL path a file in the client directory is served at */
function routeFor(relativePath: string): string {
  return `/${relativePath.split(path.sep).join(path.posix.sep)}`
}

type StaticRoute = {
  handler: RouteHandler
  metadata: AssetMetadata
  inMemory: boolean
}

/**
 * The route for one static file: in memory when it matches the patterns and
 * the size limit, otherwise read from disk. Null for missing or empty files
 */
async function createStaticRoute(
  clientDirectory: string,
  relativePath: string,
): Promise<StaticRoute | null> {
  const filepath = path.join(clientDirectory, relativePath)
  const file = Bun.file(filepath)
  if (!(await file.exists()) || file.size === 0) return null

  const metadata: AssetMetadata = {
    route: routeFor(relativePath),
    size: file.size,
    type: file.type || "application/octet-stream",
  }
  const preload =
    isFileEligibleForPreloading(relativePath) && file.size <= MAX_PRELOAD_BYTES
  if (!preload) {
    return {
      handler: createOnDemandHandler(filepath, metadata.type),
      metadata,
      inMemory: false,
    }
  }

  const bytes = new Uint8Array(await file.arrayBuffer())
  return {
    handler: createResponseHandler(createInMemoryAsset(bytes, metadata.type)),
    metadata: { ...metadata, size: bytes.byteLength },
    inMemory: true,
  }
}

/** Bytes as megabytes with two decimals, for the log */
function toMegabytes(bytes: number): string {
  return (bytes / 1024 / 1024).toFixed(2)
}

function logStaticRoutes(loaded: AssetMetadata[], skipped: AssetMetadata[]) {
  for (const file of loaded) {
    log.debug("Static file in memory", { path: file.route, bytes: file.size })
  }
  for (const file of skipped) {
    log.debug("Static file read from disk", {
      path: file.route,
      bytes: file.size,
    })
  }
  const totalPreloadedBytes = loaded.reduce((sum, file) => sum + file.size, 0)
  log.info("Static files loaded", {
    inMemory: loaded.length,
    megabytes: toMegabytes(totalPreloadedBytes),
    fromDisk: skipped.length,
  })
}

/**
 * Initialize static routes with intelligent preloading strategy
 * Small files are loaded into memory, large files are served on-demand
 */
async function initializeStaticRoutes(
  clientDirectory: string,
): Promise<PreloadResult> {
  const routes: Record<string, RouteHandler> = {}
  const loaded: AssetMetadata[] = []
  const skipped: AssetMetadata[] = []

  try {
    const glob = createCompositeGlobPattern()
    for await (const relativePath of glob.scan({ cwd: clientDirectory })) {
      try {
        const staticRoute = await createStaticRoute(
          clientDirectory,
          relativePath,
        )
        if (!staticRoute) continue
        routes[staticRoute.metadata.route] = staticRoute.handler
        ;(staticRoute.inMemory ? loaded : skipped).push(staticRoute.metadata)
      } catch (error: unknown) {
        if (error instanceof Error && error.name !== "EISDIR") {
          const filepath = path.join(clientDirectory, relativePath)
          log.error("Loading a static file failed", { filepath, error })
        }
      }
    }
    logStaticRoutes(loaded, skipped)
  } catch (error) {
    log.error("Loading the static files failed", { clientDirectory, error })
  }

  return { routes, loaded, skipped }
}

/**
 * Load the TanStack Start server handler; the process ends when it fails
 */
async function loadAppHandler(): Promise<AppHandler> {
  try {
    const serverModule = (await import(SERVER_ENTRY_POINT)) as {
      default: AppHandler
    }
    return serverModule.default
  } catch (error) {
    log.error("Loading the app failed", { error })
    process.exit(1)
  }
}

/**
 * Static files get the same security headers as pages (src/server.ts adds
 * them to everything that goes through the TanStack Start handler)
 */
function withSecurityHeaders(
  routes: Record<string, RouteHandler>,
): Record<string, RouteHandler> {
  return Object.fromEntries(
    Object.entries(routes).map(([route, serve]) => [
      route,
      async (req: Request) => {
        const response = await serve(req)
        const headers = securityHeaders({ nonce: newNonce(), production: true })
        for (const [name, value] of Object.entries(headers)) {
          if (!response.headers.has(name)) response.headers.set(name, value)
        }
        return response
      },
    ]),
  )
}

/**
 * Start Bun with the static routes first and the app for everything else
 */
function startServer(
  staticRoutes: Record<string, RouteHandler>,
  handler: AppHandler,
) {
  return Bun.serve({
    port: SERVER_PORT,

    // Bun closes a connection after 10 seconds without data, also while the
    // answer is still being worked on, e.g. by the AI. Longer than the proxy
    // waits (60 seconds), so there is only one limit to think of
    idleTimeout: 75,

    routes: {
      // Serve static assets (preloaded or on-demand)
      ...staticRoutes,

      // Fallback to TanStack Start handler for all other routes
      // (logs its requests and errors itself, see src/lib/requestLog.ts)
      "/*": (req: Request) => handler.fetch(req),
    },

    // Global error handler
    error(error) {
      log.error("Request failed", { error })
      return new Response("Internal Server Error", { status: 500 })
    },
  })
}

/**
 * Initialize the server
 */
async function initializeServer() {
  const handler = await loadAppHandler()
  const { routes } = await initializeStaticRoutes(CLIENT_DIRECTORY)
  const server = startServer(withSecurityHeaders(routes), handler)
  log.info("Server started", { port: server.port })
}

// Initialize the server
initializeServer().catch((error: unknown) => {
  log.error("Starting the server failed", { error })
  process.exit(1)
})
