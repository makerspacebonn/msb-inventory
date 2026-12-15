import { type RefObject, useEffect } from "react"

/**
 * While active, everything but the element is inert and the page doesn't
 * scroll, as behind a modal dialog: keyboard focus and screen readers stay
 * inside, wherever the element sits in the page (UX-071)
 */
export function useModalOutside(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
) {
  useEffect(() => {
    const element = ref.current
    if (!active || !element) return
    const madeInert: Element[] = []
    for (
      let node: Element = element;
      node.parentElement && node !== document.body;
      node = node.parentElement
    ) {
      for (const sibling of node.parentElement.children) {
        if (sibling !== node && !sibling.hasAttribute("inert")) {
          sibling.setAttribute("inert", "")
          madeInert.push(sibling)
        }
      }
    }
    const unlock = lockPageScroll()
    return () => {
      for (const sibling of madeInert) sibling.removeAttribute("inert")
      unlock()
    }
  }, [ref, active])
}

/**
 * Keeps the page from scrolling, also by touch on iOS, which ignores
 * `overflow: hidden`: the body is pinned where it was and put back after
 */
function lockPageScroll(): () => void {
  const { body } = document
  const scrollY = window.scrollY
  const before = body.getAttribute("style")
  Object.assign(body.style, {
    position: "fixed",
    top: `-${scrollY}px`,
    left: "0",
    right: "0",
    overflow: "hidden",
  })
  return () => {
    if (before === null) body.removeAttribute("style")
    else body.setAttribute("style", before)
    window.scrollTo(0, scrollY)
  }
}
