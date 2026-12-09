import fs from "node:fs"
import path from "node:path"
import { createFileRoute } from "@tanstack/react-router"
import { resolveInside } from "@/src/lib/safePath"

const SAVE_PATH = process.env.SAVE_PATH || ""
const BACKUPS_DIR = path.join(SAVE_PATH, "backups")

export const Route = createFileRoute("/backup/download/$")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        // Auth check - only admins can download backups
        // Dynamic import to avoid bundling server code in client
        const { sessionAccess } = await import("@/src/lib/sessionAccess")
        const access = await sessionAccess(request.headers)
        if (!access.isLoggedIn) {
          return new Response("Unauthorized", { status: 401 })
        }
        if (!access.isAdmin) {
          return new Response("Forbidden", { status: 403 })
        }

        const filename = params._splat

        // Security: only allow .zip files
        if (!filename?.endsWith(".zip")) {
          return new Response("Invalid filename", { status: 400 })
        }

        // Missing files and paths outside the backups directory look the same
        const filePath = resolveInside(BACKUPS_DIR, filename)
        if (!filePath || !fs.statSync(filePath).isFile()) {
          return new Response("Not found", { status: 404 })
        }

        return new Response(Bun.file(filePath), {
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="${path.basename(filePath)}"`,
          },
        })
      },
    },
  },
})
