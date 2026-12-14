import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useState,
} from "react"
import { nearestDay } from "./chartGeometry"
import { applySliderKey, preventsDefault, sliderKeyAction } from "./sliderKeys"

/**
 * The day the reader points at or picked with the keys (null: none), and
 * the slider's event handlers that set it
 */
export function useActiveDay(
  wrapper: RefObject<HTMLElement | null>,
  dayCount: number,
  plotWidth: number,
) {
  const [active, setActive] = useState<number | null>(null)
  const last = dayCount - 1

  const pick = (event: PointerEvent) => {
    const rect = wrapper.current?.getBoundingClientRect()
    if (!rect) return
    const day = nearestDay(event.clientX - rect.left, plotWidth, dayCount)
    if (day !== undefined) setActive(day)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const action = sliderKeyAction(event.key)
    if (!action) return
    if (preventsDefault(action)) event.preventDefault()
    setActive((current) => applySliderKey(action, current, last))
  }

  const handlers = {
    onPointerMove: pick,
    onPointerDown: pick,
    onPointerLeave: () => setActive(null),
    onFocus: () => setActive((current) => current ?? last),
    onBlur: () => setActive(null),
    onKeyDown,
  }

  return { active, handlers }
}
