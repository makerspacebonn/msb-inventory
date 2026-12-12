/**
 * OPS-004: which stored images nothing needs anymore. An image is kept while
 * an item, a location or a changelog entry names it (undo brings it back), and
 * for a day after it was written: a save stores its pictures before the row
 * that names them.
 */

export type StoredImage = {
  folder: string
  name: string
  bytes: number
  modifiedAt: Date
}

export type CleanupPlan =
  | { kind: "remove"; images: StoredImage[]; bytes: number }
  | { kind: "refused"; reason: "no-references" }

export const KEEP_NEW_IMAGES_MS = 24 * 60 * 60 * 1000

/**
 * `referenced`: the file names the database names, in any folder. With
 * images on disk but no names at all, the database is likely not the one
 * these images belong to, so nothing is removed.
 */
export function planImageCleanup(
  images: readonly StoredImage[],
  referenced: ReadonlySet<string>,
  now: Date,
): CleanupPlan {
  if (images.length > 0 && referenced.size === 0) {
    return { kind: "refused", reason: "no-references" }
  }
  const unused = images.filter(
    (image) =>
      !referenced.has(image.name) &&
      now.getTime() - image.modifiedAt.getTime() >= KEEP_NEW_IMAGES_MS,
  )
  return {
    kind: "remove",
    images: unused,
    bytes: unused.reduce((sum, image) => sum + image.bytes, 0),
  }
}
