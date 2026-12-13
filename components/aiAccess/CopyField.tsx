import { Button } from "@components/ui/button"
import { CheckIcon, CopyIcon } from "lucide-react"
import { useId, useState } from "react"

/** A text to copy, like a token or a command, with its own copy button */
export function CopyField({ label, value }: { label: string; value: string }) {
  const id = useId()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(value)
    setCopied(true)
  }
  return (
    <div className="grid grid-cols-1 gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(e) => e.target.select()}
          className="h-11 min-w-0 flex-1 rounded-md border border-input bg-background px-3 font-mono text-base"
        />
        <Button
          type="button"
          variant="outline"
          className="h-11"
          onClick={copy}
          aria-label={`${label} kopieren`}
        >
          {copied ? (
            <CheckIcon aria-hidden="true" />
          ) : (
            <CopyIcon aria-hidden="true" />
          )}
          {copied ? "Kopiert" : "Kopieren"}
        </Button>
      </div>
    </div>
  )
}
