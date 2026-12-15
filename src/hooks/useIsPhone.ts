import { useEffect, useState } from "react"

// Below Tailwind's `md`, where the app shows its phone layout
const PHONE_QUERY = "(max-width: 767px)"

/** Whether the screen is phone-sized; false until known (server render) */
export function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(false)
  useEffect(() => {
    const query = window.matchMedia(PHONE_QUERY)
    const update = () => setIsPhone(query.matches)
    update()
    query.addEventListener("change", update)
    return () => query.removeEventListener("change", update)
  }, [])
  return isPhone
}
