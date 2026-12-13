import { MapPinIcon, PackageIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import {
  GRID_TILE_SIZES,
  type ImageFolder,
  imageUrl,
  responsiveImage,
} from "@/src/lib/imageUrls"

type ThumbSize = "sm" | "md" | "tile"

const BOX: Record<ThumbSize, string> = {
  sm: "size-10 shrink-0 rounded-md",
  md: "size-16 shrink-0 rounded-lg",
  tile: "aspect-square w-full rounded-lg",
}

const ICON_SIZE: Record<ThumbSize, string> = {
  sm: "size-5",
  md: "size-6",
  tile: "size-12",
}

const PLACEHOLDER: Record<ImageFolder, typeof PackageIcon> = {
  items: PackageIcon,
  locations: MapPinIcon,
}

/**
 * The photo of an item or location as a small square, or the same
 * placeholder everywhere when it has none (ARCH-017). `sm` and `md` load
 * the small version; a `tile` picks the size its grid shows (`sizes`)
 */
export function Thumb({
  folder,
  imagePath,
  size,
  alt = "",
  sizes = GRID_TILE_SIZES,
  className,
}: {
  folder: ImageFolder
  imagePath: string | null
  size: ThumbSize
  /** Empty when a name next to it already says what it shows */
  alt?: string
  sizes?: string
  className?: string
}) {
  if (!imagePath) {
    const Icon = PLACEHOLDER[folder]
    return (
      <span
        className={cn(
          "grid place-items-center bg-muted text-muted-foreground",
          BOX[size],
          className,
        )}
        aria-hidden="true"
      >
        <Icon className={ICON_SIZE[size]} />
      </span>
    )
  }
  const source =
    size === "tile"
      ? responsiveImage(folder, imagePath, sizes)
      : { src: imageUrl(folder, imagePath, "s") }
  return (
    <img
      {...source}
      alt={alt}
      loading="lazy"
      className={cn("object-cover", BOX[size], className)}
    />
  )
}
