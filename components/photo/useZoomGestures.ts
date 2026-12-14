import { type PointerEvent, type RefObject, useRef } from "react"
import type { Point } from "@/src/lib/zoomView"

/** A finger moving at most this far is a tap */
const TAP_SLOP = 10
/** Two taps within this time are a double tap */
const DOUBLE_TAP_MS = 300
/** A swipe this long goes to the next photo */
const SWIPE = 60

/**
 * Turns pointer events on a stage into what they mean for a zoomable photo:
 * two fingers spreading, one finger moving, a swipe or a double tap. Points
 * are relative to the middle of the stage
 */
export function useZoomGestures(
  stageRef: RefObject<HTMLElement | null>,
  on: {
    /** Fingers spread by `factor` around `middle` */
    pinch: (factor: number, middle: Point) => void
    /** One finger moved by `by` */
    pan: (by: Point) => void
    /** A swipe to the next (1) or previous (-1) photo; none if undefined */
    swipe?: (step: number) => void
    doubleTap: (at: Point) => void
  },
) {
  const fingers = useRef(new Map<number, Point>())
  // No tap yet: the first one can never be the second of a double tap
  const gesture = useRef({ moved: 0, startX: 0, lastTap: -Infinity })

  /** A point on screen relative to the middle of the stage */
  const fromMiddle = (x: number, y: number): Point => {
    const box = stageRef.current?.getBoundingClientRect()
    return box
      ? { x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 }
      : { x: 0, y: 0 }
  }

  const onPointerDown = (event: PointerEvent) => {
    // Keeps the gesture when a finger leaves the stage; not every pointer
    // can be captured
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {}
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (fingers.current.size === 1) {
      gesture.current.moved = 0
      gesture.current.startX = event.clientX
    }
  }

  const onPointerMove = (event: PointerEvent) => {
    const before = fingers.current.get(event.pointerId)
    if (!before) return
    const now = { x: event.clientX, y: event.clientY }
    const others = [...fingers.current.entries()].filter(
      ([id]) => id !== event.pointerId,
    )
    fingers.current.set(event.pointerId, now)
    gesture.current.moved += Math.hypot(now.x - before.x, now.y - before.y)

    const [onlyOther] = others
    if (others.length === 1 && onlyOther) {
      const [, other] = onlyOther
      const factor =
        Math.hypot(now.x - other.x, now.y - other.y) /
        Math.max(1, Math.hypot(before.x - other.x, before.y - other.y))
      on.pinch(factor, fromMiddle((now.x + other.x) / 2, (now.y + other.y) / 2))
    } else if (others.length === 0) {
      on.pan({ x: now.x - before.x, y: now.y - before.y })
    }
  }

  const onPointerUp = (event: PointerEvent) => {
    const wasOne = fingers.current.size === 1
    fingers.current.delete(event.pointerId)
    if (!wasOne) return
    const swipe = event.clientX - gesture.current.startX
    if (on.swipe && Math.abs(swipe) > SWIPE) {
      on.swipe(swipe < 0 ? 1 : -1)
      return
    }
    if (gesture.current.moved > TAP_SLOP) return
    if (event.timeStamp - gesture.current.lastTap < DOUBLE_TAP_MS) {
      gesture.current.lastTap = -Infinity
      on.doubleTap(fromMiddle(event.clientX, event.clientY))
    } else {
      gesture.current.lastTap = event.timeStamp
    }
  }

  return {
    fromMiddle,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: (event: PointerEvent) =>
        fingers.current.delete(event.pointerId),
    },
  }
}
