import { imageUrl } from "./imageUrls"
import { pageTitle, SITE_NAME } from "./pageTitle"

/** Chat apps show about two lines; longer text only makes the page larger */
const MAX_DESCRIPTION_LENGTH = 200

function shorten(text: string): string {
  const singleLine = text.replace(/\s+/g, " ").trim()
  const characters = Array.from(singleLine)
  if (characters.length <= MAX_DESCRIPTION_LENGTH) return singleLine
  return `${characters
    .slice(0, MAX_DESCRIPTION_LENGTH - 1)
    .join("")
    .trimEnd()}…`
}

/**
 * Title and link preview (Open Graph) of an item's page: what chat apps show
 * when someone shares the link. They only accept full URLs, so without a
 * base URL the preview has no picture
 */
export function itemMeta(
  item: {
    id: number
    name: string
    description: string | null
    imagePath: string | null
  },
  baseUrl: string,
) {
  const description = shorten(item.description ?? "")
  const base = baseUrl.replace(/\/+$/, "")
  const image =
    base && item.imagePath
      ? `${base}${imageUrl("items", encodeURIComponent(item.imagePath))}`
      : null

  return [
    { title: pageTitle(item.name) },
    { property: "og:type", content: "website" },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:title", content: item.name },
    ...(base ? [{ property: "og:url", content: `${base}/i/${item.id}` }] : []),
    ...(description
      ? [
          { name: "description", content: description },
          { property: "og:description", content: description },
        ]
      : []),
    ...(image
      ? [
          { property: "og:image", content: image },
          { property: "og:image:alt", content: item.name },
          // Shows the picture large instead of as a small thumbnail
          { name: "twitter:card", content: "summary_large_image" },
        ]
      : []),
  ]
}
