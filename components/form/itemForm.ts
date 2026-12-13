import { createFormHook, createFormHookContexts } from "@tanstack/react-form"
import type { ItemFormData } from "@/src/lib/itemSchema"

// The item form's hook, shared so its parts can live in their own files

const { fieldContext, formContext } = createFormHookContexts()

const { useAppForm, withForm } = createFormHook({
  fieldComponents: {},
  formComponents: {},
  fieldContext,
  formContext,
})

export { useAppForm as useItemForm, withForm as withItemForm }

/** What parts of the form made with `withItemForm` give as their defaultValues, for the types */
export const itemFormShape = {} as ItemFormData
