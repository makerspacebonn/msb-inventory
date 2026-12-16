/** How long the phone's keyboard may take to close */
const CLOSE_WAIT_MS = 1000

/**
 * Closes the phone's keyboard and waits until the page shows at its full
 * height again. iPhone Safari places a dialog opened while the keyboard is
 * up (or still closing) where taps no longer reach it (runtime-traps,
 * 2026-12-16). Safari takes the focus away already on the tap and resizes
 * without reliable events, so the visible area itself is watched
 */
export async function closeKeyboard(): Promise<void> {
  const active = document.activeElement
  if (active instanceof HTMLElement && isTyping(active)) active.blur()
  const viewport = window.visualViewport
  if (!viewport) return
  const started = performance.now()
  while (
    !isFullHeight(viewport) &&
    performance.now() - started < CLOSE_WAIT_MS
  ) {
    // Safari keeps the visible area shifted after the keyboard until the
    // page scrolls; a dialog then locks scrolling, so it is scrolled here
    if (window.innerHeight > viewport.height + 1 || viewport.offsetTop >= 1)
      window.scrollTo(window.scrollX, window.scrollY + viewport.offsetTop)
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
}

/** No keyboard over the page and the page not scrolled within the view */
export function isFullHeight(viewport: { height: number; offsetTop: number }) {
  return (
    viewport.offsetTop < 1 && Math.abs(viewport.height - window.innerHeight) < 2
  )
}

function isTyping(element: HTMLElement) {
  return (
    element.isContentEditable ||
    element instanceof HTMLTextAreaElement ||
    (element instanceof HTMLInputElement &&
      !["checkbox", "radio", "button", "submit", "file"].includes(element.type))
  )
}
