import { createServerFn } from "@tanstack/react-start"
import { serverConfig } from "@/src/lib/serverConfig"
import { adminGuardMiddleware } from "@/src/middleware/authMiddleware"

/** OPS-004: how many unused images there are, or why none are removed */
export type ImageCleanup =
  | { kind: "ready"; count: number; bytes: number }
  | { kind: "refused"; reason: "no-references" }

// Server-only modules, loaded inside the handlers (runtime traps)
async function planCleanup() {
  const { planImageCleanup } = await import("@/src/lib/imageCleanup")
  const { listStoredImages } = await import("@/src/lib/imageCleanupFiles")
  const { ImageReferenceRepository } = await import(
    "@/src/repositories/ImageReferenceRepository"
  )
  const root = serverConfig().savePath
  // Names first: an image saved in between is new, and so kept
  const referenced = await new ImageReferenceRepository().findReferencedNames()
  const images = await listStoredImages(root)
  return { root, plan: planImageCleanup(images, referenced, new Date()) }
}

export const checkUnusedImages = createServerFn()
  .middleware([adminGuardMiddleware])
  .handler(async (): Promise<ImageCleanup> => {
    const { plan } = await planCleanup()
    if (plan.kind === "refused") return plan
    return { kind: "ready", count: plan.images.length, bytes: plan.bytes }
  })

/** Works out the unused images again, so only what is unused now goes */
export const removeUnusedImages = createServerFn({ method: "POST" })
  .middleware([adminGuardMiddleware])
  .handler(async ({ context }): Promise<ImageCleanup> => {
    const { removeStoredImages } = await import("@/src/lib/imageCleanupFiles")
    const { log } = await import("@/src/lib/log")
    const { root, plan } = await planCleanup()
    if (plan.kind === "refused") return plan
    await removeStoredImages(root, plan.images)
    log.info("Unused images removed", {
      count: plan.images.length,
      bytes: plan.bytes,
      by: context.userId,
    })
    return { kind: "ready", count: plan.images.length, bytes: plan.bytes }
  })
