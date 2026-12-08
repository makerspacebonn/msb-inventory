import { useEffect, useRef, useState } from "react"
import { showError } from "@/src/lib/showError"

/** A location that was tapped but isn't shown yet; no id = the top level */
export type OpeningLocation = { id: number | undefined }

/**
 * Loads what is needed to show a location. `opening` is set from the tap
 * until the result is shown, so that nothing is placed in the location
 * before. Only the latest tap counts: answers can overtake each other
 */
export function useOpenLocation() {
  const [opening, setOpening] = useState<OpeningLocation | null>(null)
  const latest = useRef(0)

  const cancel = () => {
    latest.current++
    setOpening(null)
  }

  // A late answer must not act on a page the user has left
  useEffect(
    () => () => {
      latest.current++
    },
    [],
  )

  const open = async <T>(
    id: number | undefined,
    load: () => Promise<T>,
    show: (loaded: T) => void,
  ) => {
    const request = ++latest.current
    setOpening({ id })
    try {
      const loaded = await load()
      if (request === latest.current) show(loaded)
    } catch (error) {
      if (request === latest.current) {
        showError(error, "Der Ort konnte nicht geöffnet werden.")
      }
    } finally {
      // Together with what `show` sets, so there's no moment in between
      if (request === latest.current) setOpening(null)
    }
  }

  return { opening, open, cancel }
}
