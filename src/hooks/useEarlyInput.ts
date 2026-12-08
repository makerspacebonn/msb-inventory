import { useHydrated } from "@tanstack/react-router"
import {
  type ChangeEvent,
  type FocusEvent,
  useLayoutEffect,
  useRef,
} from "react"

type TextField = HTMLInputElement | HTMLTextAreaElement

type TextFieldProps<T extends TextField> = {
  value?: string | number | readonly string[]
  onChange?: (event: ChangeEvent<T>) => void
  onBlur?: (event: FocusEvent<T>) => void
}

/** What was typed last, and where the cursor was; set by the script below */
type EarlyInput = { early?: { text: string; cursor: number | null } }

/**
 * Runs in <head>, before anything can be typed (UX-041):
 * - Remembers what is typed, as React resets a textarea that already had a
 *   text when it takes over
 * - Stops the browser from sending a form itself, which reloads the page and
 *   clears the form. All forms are sent by the app, once it has started
 */
export const earlyInputScript = `(function(d){d.addEventListener("input",function(e){var t=e.target;if(/^(INPUT|TEXTAREA)$/.test(t.tagName))t.early={text:t.value,cursor:t.selectionStart}},true);d.addEventListener("submit",function(e){e.preventDefault()})})(document)`

/**
 * Keeps what was typed into a field before the page started (UX-041). The
 * field comes from the server and can be used at once, but React doesn't
 * notice what happened before it took over, and would put the old value back.
 * So the field's `onChange` is called for it. Returns a ref for the field
 */
export function useEarlyInput<T extends TextField>({
  value,
  onChange,
  onBlur,
}: TextFieldProps<T>) {
  const ref = useRef<T & EarlyInput>(null)
  // False only while React takes over a page from the server
  const fromServer = useRef(!useHydrated())

  // Before the first update, which would overwrite the text
  // biome-ignore lint/correctness/useExhaustiveDependencies: only once, when React takes over
  useLayoutEffect(() => {
    const field = ref.current
    if (!field || !fromServer.current) return
    fromServer.current = false

    const { early } = field
    // Only if needed: setting the text disturbs the phone's keyboard
    if (early && field.value !== early.text) {
      field.value = early.text
      if (early.cursor !== null) {
        field.setSelectionRange(early.cursor, early.cursor)
      }
    }
    // Browsers only use \n in a field
    if (field.value === String(value ?? "").replace(/\r\n?/g, "\n")) return

    // Not a real event: React ignores one for a value it has already seen
    const event = { target: field, currentTarget: field }
    onChange?.(event as ChangeEvent<T>)
    // The user has gone on to another field, e.g. closes a list of options
    if (document.activeElement !== field) onBlur?.(event as FocusEvent<T>)
  }, [])

  return ref
}
