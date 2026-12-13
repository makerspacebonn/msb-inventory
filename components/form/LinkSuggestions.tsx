import {
  CheckIcon,
  CircleHelpIcon,
  Loader2Icon,
  SparklesIcon,
  XIcon,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { checkSuggestedLinks } from "@/src/actions/aiActions"
import type { AiItemDescription } from "@/src/lib/aiItemPrompt"
import { LINK_KIND_LABEL } from "@/src/lib/itemLinks"
import type { LinkStatus } from "@/src/lib/linkCheck"
import { SuggestionButtons } from "./SuggestionButtons"

type Checked = LinkStatus | "checking"

type SuggestedLink = AiItemDescription["links"][number]

const STATUS_TEXT: Record<Checked, string> = {
  checking: "wird geprüft …",
  ok: "gefunden",
  missing: "existiert nicht",
  unknown: "nicht prüfbar",
}

/**
 * The links the AI suggested (AI-005), each with its kind (UX-059). Each is
 * checked on the server after the analysis; links that don't exist are
 * shown crossed out and not taken
 */
export function LinkSuggestions({
  links,
  onUse,
  onDismiss,
}: {
  links: SuggestedLink[]
  onUse: (links: SuggestedLink[]) => void
  onDismiss: () => void
}) {
  // A new list on every render would check the links again each time
  const urls = useMemo(() => links.map((link) => link.url), [links])
  const [statuses, setStatuses] = useState<Record<string, LinkStatus>>({})

  useEffect(() => {
    let current = true
    checkSuggestedLinks({ data: urls })
      .then((results) => {
        if (!current) return
        setStatuses(
          Object.fromEntries(results.map(({ url, status }) => [url, status])),
        )
      })
      // Without an answer, nothing is known about the links
      .catch(() => {
        if (current) {
          setStatuses(Object.fromEntries(urls.map((url) => [url, "unknown"])))
        }
      })
    return () => {
      current = false
    }
  }, [urls])

  const statusOf = (url: string): Checked => statuses[url] ?? "checking"
  const usable = links.filter((link) => statusOf(link.url) !== "missing")

  return (
    <fieldset
      aria-label="KI-Vorschlag für Links"
      className="mt-1.5 min-w-0 pl-3 border-l-2 border-brand"
    >
      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-1">
        <SparklesIcon className="w-3 h-3 text-brand" />
        <span>KI-Vorschlag</span>
      </div>
      <ul className="space-y-1 mb-2">
        {links.map((link) => (
          <LinkRow key={link.url} link={link} status={statusOf(link.url)} />
        ))}
      </ul>
      {usable.length === 0 && (
        <p className="mb-2 text-sm text-muted-foreground">
          Keiner der vorgeschlagenen Links existiert.
        </p>
      )}
      <SuggestionButtons
        onUse={usable.length > 0 ? () => onUse(usable) : undefined}
        onDismiss={onDismiss}
      />
    </fieldset>
  )
}

function LinkRow({
  link: { art, url },
  status,
}: {
  link: SuggestedLink
  status: Checked
}) {
  const Icon = {
    checking: Loader2Icon,
    ok: CheckIcon,
    missing: XIcon,
    unknown: CircleHelpIcon,
  }[status]
  return (
    <li className="pb-2 text-sm">
      <span className="block pt-2 font-medium">{LINK_KIND_LABEL[art]}</span>
      {status === "missing" ? (
        <s className="block pt-1 pb-1 break-all text-muted-foreground">{url}</s>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          // Tall enough to tap on a phone
          className="block pt-1 pb-1 min-h-11 break-all text-brand-text hover:underline"
        >
          {url}
        </a>
      )}
      <span
        className={`mt-0.5 flex items-center gap-1 text-xs ${
          status === "missing" ? "text-warning" : "text-muted-foreground"
        }`}
      >
        <Icon
          className={`h-3 w-3 shrink-0 ${status === "checking" ? "animate-spin" : ""}`}
          aria-hidden="true"
        />
        {STATUS_TEXT[status]}
      </span>
    </li>
  )
}
