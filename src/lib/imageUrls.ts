/**
 * The folders under the save path that hold uploaded images, the only ones
 * `/img/$` serves. Everything else there (backups, the resize cache) stays
 * private
 */
export const IMAGE_FOLDERS = ["items", "locations"] as const
export type ImageFolder = (typeof IMAGE_FOLDERS)[number]

export const isImageFolder = (name: string): name is ImageFolder =>
  (IMAGE_FOLDERS as readonly string[]).includes(name)

/**
 * Sizes the image route serves, by their longest side in pixels. `s` is for
 * thumbnails up to 64 CSS px (sharp on 3x screens), `m` for list tiles,
 * `full` for the largest view
 */
export const IMAGE_SIDES = { s: 200, m: 600, full: 1000 } as const

export type ImageSize = keyof typeof IMAGE_SIDES

const SIZES = Object.keys(IMAGE_SIDES) as ImageSize[]

/** The size a `?size=` parameter asks for; anything else means full size */
export function imageSizeFrom(param: string | null): ImageSize {
  return param === "s" || param === "m" ? param : "full"
}

/** URL of an uploaded image in the given size */
export function imageUrl(
  folder: ImageFolder,
  fileName: string,
  size: ImageSize = "full",
): string {
  const base = `/img/${folder}/${fileName}`
  return size === "full" ? base : `${base}?size=${size}`
}

/**
 * `src`, `srcSet` and `sizes` for an `<img>` shown `sizes` wide: the browser
 * fetches the smallest version that is still sharp on its screen
 */
export function responsiveImage(
  folder: ImageFolder,
  fileName: string,
  sizes: string,
): { src: string; srcSet: string; sizes: string } {
  return {
    src: imageUrl(folder, fileName, "m"),
    srcSet: SIZES.map(
      (size) => `${imageUrl(folder, fileName, size)} ${IMAGE_SIDES[size]}w`,
    ).join(", "),
    sizes,
  }
}

/**
 * Width of a tile in the location page's grids: two columns, three from
 * 640px on, in a column of 32rem
 */
export const GRID_TILE_SIZES = "(min-width: 640px) 160px, 50vw"
