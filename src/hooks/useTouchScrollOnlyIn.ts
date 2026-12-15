import { type RefObject, useEffect } from "react"

/**
 * While active, a swipe inside `root` only scrolls `scrollArea`, and only
 * while that can still move that way (UX-071). iOS Safari otherwise hands
 * the swipe on: with the keyboard open it moves the visible part of the
 * page, which looks as if the page behind the full-screen search scrolls
 */
export function useTouchScrollOnlyIn(
  root: RefObject<HTMLElement | null>,
  scrollArea: RefObject<HTMLElement | null>,
  active: boolean,
) {
  useEffect(() => {
    const element = root.current
    if (!active || !element) return
    let lastY = 0
    const onStart = (event: TouchEvent) => {
      lastY = event.touches[0]?.clientY ?? 0
    }
    const onMove = (event: TouchEvent) => {
      const y = event.touches[0]?.clientY ?? lastY
      const down = y < lastY // finger up: content moves down
      lastY = y
      const area = scrollArea.current
      const inArea = area?.contains(event.target as Node) ?? false
      if (!area || !inArea || !canScroll(area, down)) event.preventDefault()
    }
    element.addEventListener("touchstart", onStart, { passive: true })
    element.addEventListener("touchmove", onMove, { passive: false })
    return () => {
      element.removeEventListener("touchstart", onStart)
      element.removeEventListener("touchmove", onMove)
    }
  }, [root, scrollArea, active])
}

/** Whether the area can scroll further down (or up) */
function canScroll(area: HTMLElement, down: boolean): boolean {
  if (down) return area.scrollTop + area.clientHeight < area.scrollHeight - 1
  return area.scrollTop > 0
}
