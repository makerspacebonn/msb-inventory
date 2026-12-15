import { type CSSProperties, useEffect, useState } from "react"

/**
 * Position and height of the part of the screen the keyboard leaves free,
 * for something that fills it (UX-071). iOS doesn't shrink the page for the
 * keyboard, only this visual viewport. Undefined where it isn't known
 */
export function useVisibleViewport(active: boolean): CSSProperties | undefined {
  const [style, setStyle] = useState<CSSProperties>()
  useEffect(() => {
    const viewport = window.visualViewport
    if (!active || !viewport) return
    const update = () =>
      setStyle({ top: viewport.offsetTop, height: viewport.height })
    update()
    viewport.addEventListener("resize", update)
    viewport.addEventListener("scroll", update)
    return () => {
      viewport.removeEventListener("resize", update)
      viewport.removeEventListener("scroll", update)
      setStyle(undefined)
    }
  }, [active])
  return style
}
