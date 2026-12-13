import { SuggestInput, type SuggestInputProps } from "./SuggestInput"

type CategoryComboboxProps = Omit<
  SuggestInputProps,
  "suggestions" | "listLabel" | "newOptionLabel"
> & { categories: string[] }

// Text input with a filtered list of existing categories. If nothing
// matches, the last option creates the typed category (it's added to the
// list when the item is saved).
export function CategoryCombobox({
  categories,
  ...props
}: CategoryComboboxProps) {
  return (
    <SuggestInput
      {...props}
      suggestions={categories}
      listLabel="Kategorien"
      placeholder="Kategorie wählen..."
      newOptionLabel={(typed) => `Neue Kategorie „${typed}" anlegen`}
    />
  )
}
