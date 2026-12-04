import { describe, expect, it } from "vitest"
import {
  parseThemeChoice,
  resolveTheme,
  THEME_STORAGE_KEY,
  themeScript,
} from "./theme"

// Runs the inline <head> script against a fake page
function runThemeScript(stored: string | null, prefersDark: boolean) {
  const classes = new Set<string>()
  const style: { colorScheme?: string } = {}
  const document = {
    documentElement: {
      classList: {
        toggle: (name: string, on: boolean) =>
          on ? classes.add(name) : classes.delete(name),
      },
      style,
    },
  }
  const localStorage = {
    getItem: (key: string) => (key === THEME_STORAGE_KEY ? stored : null),
  }
  const matchMedia = () => ({ matches: prefersDark })
  new Function("document", "localStorage", "matchMedia", themeScript)(
    document,
    localStorage,
    matchMedia,
  )
  return { dark: classes.has("dark"), colorScheme: style.colorScheme }
}

describe("parseThemeChoice", () => {
  it.each([
    { raw: "light", choice: "light" },
    { raw: "dark", choice: "dark" },
    { raw: "system", choice: "system" },
    { raw: null, choice: "system" },
    { raw: "blue", choice: "system" },
  ])("$raw → $choice", ({ raw, choice }) => {
    expect(parseThemeChoice(raw)).toBe(choice)
  })
})

describe("resolveTheme", () => {
  it.each([
    { choice: "system", prefersDark: true, theme: "dark" },
    { choice: "system", prefersDark: false, theme: "light" },
    { choice: "light", prefersDark: true, theme: "light" },
    { choice: "dark", prefersDark: false, theme: "dark" },
  ] as const)(
    "$choice with a dark device: $prefersDark → $theme",
    ({ choice, prefersDark, theme }) => {
      expect(resolveTheme(choice, prefersDark)).toBe(theme)
    },
  )
})

describe("themeScript", () => {
  // The inline script repeats resolveTheme; both must agree
  it.each(
    [null, "system", "light", "dark", "blue"].flatMap((stored) =>
      [true, false].map((prefersDark) => ({ stored, prefersDark })),
    ),
  )(
    "matches resolveTheme for $stored with a dark device: $prefersDark",
    ({ stored, prefersDark }) => {
      const theme = resolveTheme(parseThemeChoice(stored), prefersDark)
      expect(runThemeScript(stored, prefersDark)).toEqual({
        dark: theme === "dark",
        colorScheme: theme,
      })
    },
  )
})
