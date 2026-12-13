import { FieldError } from "@components/ui/field"
import type { ComponentProps } from "react"

// A field's error message, tied to its field for screen readers (UX-042)

type CheckedField = {
  name: string
  state: {
    meta: {
      isValid: boolean
      errors: ComponentProps<typeof FieldError>["errors"]
    }
  }
}

/** The id of a field's error message */
const errorId = (name: string) => `${name}-error`

/** Marks a field as wrong and points to its message */
export function errorProps(
  field: Omit<CheckedField, "state"> & {
    state: { meta: { isValid: boolean } }
  },
) {
  return field.state.meta.isValid
    ? {}
    : { "aria-invalid": true, "aria-describedby": errorId(field.name) }
}

/** The message of a wrong field, nothing while it is right */
export function FieldMessage({ field }: { field: CheckedField }) {
  if (field.state.meta.isValid) return null
  return (
    <FieldError id={errorId(field.name)} errors={field.state.meta.errors} />
  )
}

/**
 * Moves focus to the first field with an error, so keyboard and screen
 * reader users land where to correct; a field without its own input (the
 * pictures, the tags) gets its first control focused
 */
export function focusFirstError(form: HTMLFormElement) {
  const message = form.querySelector<HTMLElement>('[data-slot="field-error"]')
  if (!message) return
  const field =
    form.querySelector<HTMLElement>(`[aria-describedby~="${message.id}"]`) ??
    message.parentElement?.querySelector<HTMLElement>(
      "input, textarea, button, [tabindex]",
    )
  message.scrollIntoView({ block: "center" })
  field?.focus({ preventScroll: true })
}
