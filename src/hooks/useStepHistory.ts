import { useNavigate, useRouter, useSearch } from "@tanstack/react-router"
import { useEffect, useState } from "react"

/**
 * Steps of a page (e.g. choosing a place, then marking it) as entries in the
 * browser history: the URL counts them (`?step=2`), so the phone's back
 * gesture goes one step back instead of leaving the page (UX-080). The
 * steps themselves stay in memory; after a reload the page starts over
 */
export function useStepHistory<T>() {
  const navigate = useNavigate()
  const router = useRouter()
  const depth = useSearch({
    strict: false,
    select: (search) => {
      const step: unknown = "step" in search ? search.step : undefined
      return typeof step === "number" ? step : 0
    },
  })
  const [steps, setSteps] = useState<T[]>([])

  // After a reload or going forward, the steps aren't known any more
  useEffect(() => {
    if (depth > steps.length)
      void navigate({
        to: ".",
        search: (prev) => ({ ...prev, step: steps.length || undefined }),
        replace: true,
      })
  }, [depth, steps.length, navigate])

  const goTo = (count: number) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, step: count || undefined }),
    })

  return {
    current: depth > 0 ? (steps[depth - 1] ?? null) : null,
    /** Opens a step; back leads to the one before */
    push: (step: T) => {
      setSteps((all) => [...all.slice(0, depth), step])
      void goTo(depth + 1)
    },
    /** Changes the open step, e.g. another level in a picker */
    replace: (step: T) =>
      setSteps((all) => [...all.slice(0, Math.max(depth - 1, 0)), step]),
    /** One step back, as the back gesture does */
    back: () => router.history.back(),
    /** Back to the page itself, e.g. once a step is done */
    backToStart: () => {
      if (depth > 0) router.history.go(-depth)
    },
  }
}

export type StepHistory<T> = ReturnType<typeof useStepHistory<T>>
