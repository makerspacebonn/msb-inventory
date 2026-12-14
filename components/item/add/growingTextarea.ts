import { type RefObject, useEffect } from "react"

/** Makes a text box as tall as its text */
export function growTextarea(textarea: HTMLTextAreaElement | null) {
  if (!textarea) return
  textarea.style.height = "auto"
  textarea.style.height = `${textarea.scrollHeight}px`
}

/** Grows the text box once its value is in, i.e. after the next tick */
export function growSoon(ref: RefObject<HTMLTextAreaElement | null>) {
  setTimeout(() => growTextarea(ref.current), 0)
}

/**
 * Grows the text box to an existing item's text when the item is loaded
 * (delayed, so the form's values are in); nothing for a new item
 */
export function useGrowForItem(
  ref: RefObject<HTMLTextAreaElement | null>,
  existingItem: unknown,
) {
  useEffect(() => {
    if (existingItem) {
      const timer = setTimeout(() => growTextarea(ref.current), 0)
      return () => clearTimeout(timer)
    }
  }, [existingItem, ref])
}
