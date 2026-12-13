import { Input } from "@components/ui/input"
import { PlusIcon } from "lucide-react"
import { type KeyboardEvent, useId, useState } from "react"

export type SuggestInputProps = {
  id?: string
  value: string
  /** What may be chosen, in the order shown; filtered by what is typed */
  suggestions: readonly string[]
  /** What screen readers call the list */
  listLabel: string
  onChange: (value: string) => void
  onBlur?: () => void
  placeholder?: string
  /** An extra last option for a typed text not in the list, e.g. "anlegen" */
  newOptionLabel?: (typed: string) => string
  "aria-label"?: string
  "aria-invalid"?: boolean
  "aria-describedby"?: string
}

type Option = { value: string; label: string; isNew: boolean }

/**
 * A text field that suggests what others have entered: a filtered list
 * below it, chosen by tap or keyboard (UX-042: the highlighted option is
 * announced while focus stays in the field). Anything else may be typed
 */
export function SuggestInput({
  id,
  value,
  suggestions,
  listLabel,
  onChange,
  onBlur,
  placeholder,
  newOptionLabel,
  ...aria
}: SuggestInputProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [highlighted, setHighlighted] = useState(0)
  const listId = useId()
  const optionId = (index: number) => `${listId}-${index}`

  const typed = value.trim()
  const query = typed.toLowerCase()
  const matches = suggestions.filter((s) => s.toLowerCase().includes(query))
  const hasExactMatch = suggestions.some((s) => s.toLowerCase() === query)

  const options: Option[] = matches.map((s) => ({
    value: s,
    label: s,
    isNew: false,
  }))
  if (newOptionLabel && query && !hasExactMatch) {
    options.push({ value: typed, label: newOptionLabel(typed), isNew: true })
  }
  const showList = isOpen && options.length > 0

  const select = (option: Option) => {
    onChange(option.value)
    setIsOpen(false)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setIsOpen(true)
      setHighlighted((h) => Math.min(h + 1, options.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setHighlighted((h) => Math.max(h - 1, 0))
    } else if (e.key === "Enter" && showList && options[highlighted]) {
      e.preventDefault() // don't submit the form
      select(options[highlighted])
    } else if (e.key === "Escape") {
      setIsOpen(false)
    }
  }

  return (
    <div className="relative">
      <Input
        id={id}
        role="combobox"
        {...aria}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && options[highlighted] ? optionId(highlighted) : undefined
        }
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(e) => {
          onChange(e.target.value)
          setIsOpen(true)
          setHighlighted(0)
        }}
        onFocus={() => setIsOpen(true)}
        onBlur={() => {
          setIsOpen(false)
          onBlur?.()
        }}
        onKeyDown={handleKeyDown}
      />
      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label={listLabel}
          className="absolute z-10 mt-1 w-full max-h-64 overflow-auto rounded-md border bg-popover shadow-md"
        >
          {options.map((option, index) => (
            <div
              key={option.label}
              id={optionId(index)}
              role="option"
              tabIndex={-1}
              aria-selected={index === highlighted}
              className={`flex min-h-11 items-center gap-2 px-3 py-2 text-sm cursor-pointer break-words ${
                index === highlighted ? "bg-muted" : ""
              } ${option.isNew ? "text-brand-text" : ""}`}
              // mousedown instead of click: runs before the input's blur
              onMouseDown={(e) => {
                e.preventDefault()
                select(option)
              }}
              onMouseEnter={() => setHighlighted(index)}
            >
              {option.isNew && <PlusIcon className="w-4 h-4 shrink-0" />}
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
