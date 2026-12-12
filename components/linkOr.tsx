import { cloneElement, type ReactElement, type ReactNode } from "react"

/**
 * A button's content, inside `link` if there is one: for buttons that either
 * do something or lead somewhere (`<Button asChild>` with a router link)
 */
export function linkOr(link: ReactElement | undefined, content: ReactNode) {
  return link ? cloneElement(link, {}, content) : content
}
