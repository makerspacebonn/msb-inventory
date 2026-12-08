import type { Area } from "react-easy-crop"
import { encodeWithinBudget, fitWithin } from "@/src/lib/imageSize"

export const createImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.addEventListener("load", () => resolve(image))
    image.addEventListener("error", (error) => reject(error))
    image.setAttribute("crossOrigin", "anonymous") // needed to avoid cross-origin issues on CodeSandbox
    image.src = url
  })

export function getRadianAngle(degreeValue: number): number {
  return (degreeValue * Math.PI) / 180
}

/**
 * Returns the new bounding area of a rotated rectangle.
 */
export function rotateSize(width: number, height: number, rotation: number) {
  const rotRad = getRadianAngle(rotation)

  return {
    width:
      Math.abs(Math.cos(rotRad) * width) + Math.abs(Math.sin(rotRad) * height),
    height:
      Math.abs(Math.sin(rotRad) * width) + Math.abs(Math.cos(rotRad) * height),
  }
}

/**
 * Crops (and rotates) an image and returns it as a JPEG data URL, or null
 * if the browser has no 2D canvas.
 *
 * Adapted from the README of https://github.com/DominicTobias/react-image-crop
 */
export async function getCroppedImg(
  imageSrc: string,
  pixelCrop: Area,
  rotation = 0,
  flip = { horizontal: false, vertical: false },
): Promise<string | null> {
  const image = await createImage(imageSrc)
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")

  if (!ctx) {
    return null
  }

  // The crop area is relative to the bounding box of the rotated image
  const { width: bBoxWidth, height: bBoxHeight } = rotateSize(
    image.width,
    image.height,
    rotation,
  )

  // Shrink the photo until the save request stays under the proxy's limit
  // (413 otherwise); detailed photos need more than a smaller size
  return encodeWithinBudget(({ maxSide, quality }) => {
    const output = fitWithin(pixelCrop, maxSide)
    // Also resets the transformation
    canvas.width = output.width
    canvas.height = output.height
    ctx.imageSmoothingQuality = "high"

    // Draws straight to the small result: a canvas of the photo's full size
    // stays empty on iOS above 16.7 megapixels, without an error
    ctx.scale(output.width / pixelCrop.width, output.height / pixelCrop.height)
    ctx.translate(bBoxWidth / 2 - pixelCrop.x, bBoxHeight / 2 - pixelCrop.y)
    ctx.rotate(getRadianAngle(rotation))
    ctx.scale(flip.horizontal ? -1 : 1, flip.vertical ? -1 : 1)
    ctx.drawImage(image, -image.width / 2, -image.height / 2)
    return canvas.toDataURL("image/jpeg", quality)
  })
}
