import type { Page } from "@playwright/test"

/**
 * What on the page is smaller than the MakerSpace styleguide allows: text
 * below 14 px, text in fields below 16 px (iPhones zoom in on it), controls
 * with a touch area below 44 x 44 px, or a page wider than the screen. The
 * touch area is tried out, so it also finds neighbours that cover each other
 */
export const tooSmall = (page: Page, within?: string): Promise<string[]> =>
  page.evaluate(async (within) => {
    // A dialog that is still opening moves and grows; spinners never end
    await Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => null)),
    )

    const found = new Set<string>()
    // With a dialog open, only the dialog can be used; a panel over the page
    // (the search results) is checked on its own, as `within`
    const root =
      (within && document.querySelector(within)) ||
      [...document.querySelectorAll('[role="dialog"]')].at(-1) ||
      document.body

    const isVisible = (element: Element) => {
      const { width, height } = element.getBoundingClientRect()
      // Text for screen readers is 1 px large
      return width > 1 && height > 1 && element.checkVisibility()
    }
    const nameOf = (element: Element) =>
      `${element.tagName.toLowerCase()} "${(
        element.getAttribute("aria-label") ||
        element.textContent ||
        element.getAttribute("placeholder") ||
        element.id
      )
        .trim()
        .slice(0, 40)}"`
    const fontSize = (element: Element) =>
      Number.parseFloat(getComputedStyle(element).fontSize)

    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (texts.nextNode()) {
      const parent = texts.currentNode.parentElement
      if (!parent || !texts.currentNode.textContent?.trim()) continue
      if (isVisible(parent) && fontSize(parent) < 14) {
        found.add(`text ${fontSize(parent)} px: ${nameOf(parent)}`)
      }
    }

    const typing =
      'input:not([type="file"], [type="checkbox"], [type="radio"]), textarea, select'
    for (const field of root.querySelectorAll(typing)) {
      if (isVisible(field) && fontSize(field) < 16) {
        found.add(`field text ${fontSize(field)} px: ${nameOf(field)}`)
      }
    }

    const controls =
      'button, a[href], input:not([type="file"]), textarea, select, summary, [role="option"]'
    for (const control of root.querySelectorAll<HTMLElement>(controls)) {
      // Links within a sentence can't be larger than the text
      if (!isVisible(control) || control.matches("p a")) continue
      // Markers on a location photo sit where the things are, so they may
      // cover each other and the photo under them (UX-077, 2026-12-16)
      if (control.closest("[data-photo-markers]")) continue
      const disabled = control.matches(":disabled")
      control.scrollIntoView({ block: "center", inline: "center" })
      const { left, top, width, height } = control.getBoundingClientRect()
      const x = left + width / 2
      const y = top + height / 2
      const label = control.closest("label")
      const reaches = (dx: number, dy: number) => {
        const hit = document.elementFromPoint(x + dx, y + dy)
        return control.contains(hit) || !!label?.contains(hit)
      }
      // Disabled controls can't be hit, so only their size counts
      const high = disabled ? height >= 44 : reaches(0, -21) && reaches(0, 21)
      // A label is wide enough, but its box may be at the edge of it
      const wide = disabled
        ? width >= 44
        : label
          ? label.getBoundingClientRect().width >= 44
          : reaches(-21, 0) && reaches(21, 0)
      if (!high || !wide) {
        found.add(
          `touch area (${Math.round(width)} x ${Math.round(height)} px): ${nameOf(control)}`,
        )
      }
    }

    const { scrollWidth, clientWidth } = document.documentElement
    if (scrollWidth > clientWidth) {
      found.add(`page ${scrollWidth - clientWidth} px wider than the screen`)
    }
    return [...found]
  }, within)
