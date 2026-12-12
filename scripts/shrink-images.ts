/**
 * OPS-007: shrinks stored item and location images larger than the app shows
 * (`MAX_IMAGE_SIDE`). Reports only, unless called with --apply. Keeps file
 * names; existing backups keep the originals until they are deleted.
 *
 *   bun scripts/shrink-images.ts            # what would change
 *   bun scripts/shrink-images.ts --apply    # shrink them
 *
 * In production: docker compose exec -u bun <app> bun scripts/shrink-images.ts
 */
import path from "node:path"
import { shrinkStoredImages } from "../src/lib/imageShrink"
import { MAX_IMAGE_SIDE } from "../src/lib/imageSize"

const savePath = process.env.SAVE_PATH
if (!savePath) {
  process.stderr.write("SAVE_PATH is not set\n")
  process.exit(1)
}
const apply = process.argv.includes("--apply")
const report = await shrinkStoredImages(
  ["items", "locations"].map((folder) => path.join(savePath, folder)),
  apply,
)
const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`
process.stdout.write(
  `${report.shrunk} of ${report.checked} images larger than ${MAX_IMAGE_SIDE} px: ` +
    `${mb(report.bytesBefore)} → ${mb(report.bytesAfter)}` +
    `${apply ? ", shrunk" : ". Nothing changed; run with --apply to shrink them"}\n`,
)
process.exit(0)
