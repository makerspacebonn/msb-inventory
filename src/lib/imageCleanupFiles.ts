import fs from "node:fs"
import path from "node:path"
import type { StoredImage } from "./imageCleanup"

/** OPS-004: the folders under SAVE_PATH that hold uploaded images */
export const IMAGE_FOLDERS = ["items", "locations"] as const

/** Every stored image, without hidden files such as unfinished writes */
export async function listStoredImages(root: string): Promise<StoredImage[]> {
  const images: StoredImage[] = []
  for (const folder of IMAGE_FOLDERS) {
    const dir = path.join(root, folder)
    if (!fs.existsSync(dir)) continue
    for (const entry of await fs.promises.readdir(dir, {
      withFileTypes: true,
    })) {
      if (!entry.isFile() || entry.name.startsWith(".")) continue
      const stat = await fs.promises.stat(path.join(dir, entry.name))
      images.push({
        folder,
        name: entry.name,
        bytes: stat.size,
        modifiedAt: stat.mtime,
      })
    }
  }
  return images
}

/**
 * Deletes the images and their resized copies in the cache (`/img` writes
 * them to `.cache/<size>/<folder>/<name>`)
 */
export async function removeStoredImages(
  root: string,
  images: readonly StoredImage[],
): Promise<void> {
  const cache = path.join(root, ".cache")
  const sizes = fs.existsSync(cache)
    ? (await fs.promises.readdir(cache, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    : []
  for (const { folder, name } of images) {
    await fs.promises.rm(path.join(root, folder, name), { force: true })
    for (const size of sizes) {
      await fs.promises.rm(path.join(cache, size, folder, name), {
        force: true,
      })
    }
  }
}
