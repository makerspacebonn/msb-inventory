// Light or dark look (UX-032). The choice is kept per device in
// localStorage; "system" follows the device's setting. The class `dark` on
// <html> switches the colour roles in styles.css.

export const THEME_CHOICES = ["system", "light", "dark"] as const
export type ThemeChoice = (typeof THEME_CHOICES)[number]
export type Theme = "light" | "dark"

export const THEME_STORAGE_KEY = "theme"
const DARK_QUERY = "(prefers-color-scheme: dark)"

/** A stored value, or "system" for anything unknown (also nothing stored) */
export function parseThemeChoice(raw: unknown): ThemeChoice {
  return THEME_CHOICES.find((choice) => choice === raw) ?? "system"
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): Theme {
  switch (choice) {
    case "system":
      return prefersDark ? "dark" : "light"
    case "light":
    case "dark":
      return choice
    default:
      return choice satisfies never
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement
  root.classList.toggle("dark", theme === "dark")
  // Native controls (scrollbars, date pickers) follow as well
  root.style.colorScheme = theme
}

// Runs in <head> before the first paint, so the page doesn't flash in the
// wrong look. Same logic as parseThemeChoice/resolveTheme/applyTheme, kept
// small because it is inlined into every page.
export const themeScript = `(function(){try{var c=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});var d=c==="dark"||(c!=="light"&&matchMedia(${JSON.stringify(
  DARK_QUERY,
)}).matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})()`

// A small store for useSyncExternalStore: the choice, changed by the menu,
// by another tab (storage event) or, for "system", by the device setting.
const listeners = new Set<() => void>()
// One shared query: a MediaQueryList nobody references can be garbage
// collected together with its change listener
let darkQuery: MediaQueryList | undefined
const prefersDark = () => (darkQuery ??= matchMedia(DARK_QUERY))

function readChoice(): ThemeChoice {
  try {
    return parseThemeChoice(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    // Storage blocked (private mode in some browsers)
    return "system"
  }
}

function applyCurrent() {
  applyTheme(resolveTheme(readChoice(), prefersDark().matches))
}

function update() {
  applyCurrent()
  for (const listener of listeners) listener()
}

export function subscribeTheme(listener: () => void): () => void {
  if (listeners.size === 0) {
    window.addEventListener("storage", update)
    prefersDark().addEventListener("change", update)
    // Catches changes between the inline script and hydration
    applyCurrent()
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      window.removeEventListener("storage", update)
      prefersDark().removeEventListener("change", update)
    }
  }
}

export const getThemeChoice = readChoice
/** The server doesn't know the choice; the inline script has applied it */
export const getServerThemeChoice = (): ThemeChoice => "system"

export function setThemeChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, choice)
  } catch {
    // Not remembered, but still applied for this page
    applyTheme(resolveTheme(choice, prefersDark().matches))
    return
  }
  update()
}
