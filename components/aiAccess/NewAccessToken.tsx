import { Button } from "@components/ui/button"
import { CheckIcon, CopyIcon } from "lucide-react"
import { useId, useState } from "react"

/** The command that connects Claude Code with the inventory */
export const claudeCommand = (mcpUrl: string, token: string) =>
  `claude mcp add --transport http msb-inventar ${mcpUrl} --header "Authorization: Bearer ${token}"`

/**
 * A token just created (AI-006): shown this once, with the command to set
 * up Claude Code with it
 */
export function NewAccessToken({
  name,
  token,
  mcpUrl,
}: {
  name: string
  token: string
  mcpUrl: string
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className="grid grid-cols-1 gap-3 rounded-xl border border-brand bg-card p-4"
    >
      <h2 id={headingId} className="text-lg font-semibold">
        Neuer Zugang „{name}“
      </h2>
      <p className="text-sm">
        Er ist <strong>nur jetzt</strong> zu sehen. Gib ihn niemandem weiter:
        Wer ihn hat, kann das Inventar in deinem Namen ändern.
      </p>
      <CopyField label="Zugang" value={token} />
      <p className="text-sm">So richtest du Claude Code damit ein:</p>
      <CopyField
        label="Befehl für Claude Code"
        value={claudeCommand(mcpUrl, token)}
      />
    </section>
  )
}

function CopyField({ label, value }: { label: string; value: string }) {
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
