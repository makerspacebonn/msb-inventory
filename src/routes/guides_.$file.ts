import fs from "node:fs"
import path from "node:path"
import { createFileRoute } from "@tanstack/react-router"
import { byteRange } from "@/src/lib/byteRange"
import { guideFileType } from "@/src/lib/guides"

// The files of the how-to videos, for everyone (UX-085). Not in `public/`:
// the build would copy them into the app's layer of the image, which every
// release replaces
export const Route = createFileRoute("/guides_/$file")({
  server: {
    handlers: {
      GET: ({ params, request }) =>
        serveGuideFile(params.file, request.headers.get("range")),
    },
  },
})

async function serveGuideFile(
  name: string,
  rangeHeader: string | null,
): Promise<Response> {
  // Only known names, so the path can't lead out of the folder
  const type = guideFileType(name)
  const file = path.resolve("guides", name)
  if (!type || !fs.existsSync(file))
    return new Response("Not found", { status: 404 })

  const content = await fs.openAsBlob(file)
  const range = byteRange(rangeHeader, content.size)
  if (range === "unsatisfiable")
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${content.size}` },
    })

  const headers = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=3600",
  }
  if (!range)
    return new Response(content.stream(), {
      headers: { ...headers, "Content-Length": String(content.size) },
    })
  const { start, end } = range
  return new Response(content.slice(start, end + 1).stream(), {
    status: 206,
    headers: {
      ...headers,
      "Content-Length": String(end - start + 1),
      "Content-Range": `bytes ${start}-${end}/${content.size}`,
    },
  })
}
