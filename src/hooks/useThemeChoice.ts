import { useSyncExternalStore } from "react"
import {
  getServerThemeChoice,
  getThemeChoice,
  setThemeChoice,
  subscribeTheme,
  type ThemeChoice,
} from "@/src/lib/theme"

/** The light/dark choice of this device, and a way to change it */
export function useThemeChoice(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const choice = useSyncExternalStore(
    subscribeTheme,
    getThemeChoice,
    getServerThemeChoice,
  )
  return [choice, setThemeChoice]
}
