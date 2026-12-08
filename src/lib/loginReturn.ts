/** Where a login in a second tab ends: the page that closes it again */
export const LOGIN_DONE_PATH = "/login/done"

/**
 * The page to return to after logging in, from the URL. Only paths of this
 * app: a link to the login must not be able to lead to another site
 */
export function safeReturnPath(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.startsWith("/")) return undefined
  const base = "http://app.invalid"
  // Browsers read "//host" and "/\host" as another site
  if (!URL.canParse(value, base)) return undefined
  const url = new URL(value, base)
  if (url.origin !== base || url.pathname.startsWith("//")) return undefined
  return url.pathname + url.search + url.hash
}

/** Search params of a link to the login that returns to the current page */
export function returnTo(href: string): { redirect?: string } {
  const path = safeReturnPath(href)
  if (!path || path === "/" || /^\/(login|sso)\b/.test(path)) return {}
  return { redirect: path }
}
