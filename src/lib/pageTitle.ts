export const SITE_NAME = "MSB Inventar"

/** "Konten | MSB Inventar": what the browser tab and history show */
export function pageTitle(name?: string): string {
  return name ? `${name} | ${SITE_NAME}` : SITE_NAME
}

/** A route's `head` that only sets the title */
export function titleHead(name: string) {
  return { meta: [{ title: pageTitle(name) }] }
}
