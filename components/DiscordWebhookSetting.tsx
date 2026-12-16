import { Button } from "@components/ui/button"
import { useSaveAndReload } from "@components/useSaveAndReload"
import { useId, useState } from "react"
import {
  removeDiscordWebhook,
  setDiscordWebhook,
} from "@/src/actions/settingsActions"

const inputClass =
  "h-11 min-w-0 flex-1 basis-48 rounded-md border border-input bg-background px-3 text-base"

/**
 * The Discord channel lendings are posted to (LEND-012). The address is
 * only entered, never shown again: it lets anyone post to the channel
 */
export function DiscordWebhookSetting({ set }: { set: boolean }) {
  const inputId = useId()
  const hintId = useId()
  const { saving, save } = useSaveAndReload()
  const [url, setUrl] = useState("")

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const done = await save(
      () => setDiscordWebhook({ data: { url } }),
      "Ausleihen werden jetzt in Discord gepostet",
      "Der Webhook konnte nicht gespeichert werden.",
    )
    if (done) setUrl("")
  }
  const remove = () =>
    save(
      () => removeDiscordWebhook(),
      "Ausleihen werden nicht mehr in Discord gepostet",
      "Der Webhook konnte nicht entfernt werden.",
    )

  return (
    <div className="grid gap-3">
      <p>
        {set
          ? "Ausleihen und Rückgaben werden in Discord gepostet."
          : "Ausleihen werden nicht in Discord gepostet."}
      </p>
      <form onSubmit={submit} className="grid gap-1">
        <label htmlFor={inputId} className="font-medium">
          {set ? "Anderer Webhook" : "Webhook-Adresse"}
        </label>
        <div className="flex flex-wrap gap-2">
          <input
            id={inputId}
            type="url"
            required
            autoComplete="off"
            aria-describedby={hintId}
            placeholder="https://discord.com/api/webhooks/…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className={inputClass}
          />
          <Button type="submit" className="h-11" disabled={saving}>
            Speichern
          </Button>
        </div>
        <p id={hintId} className="text-sm text-muted-foreground">
          In Discord: Kanal bearbeiten › Integrationen › Webhooks. Gepostet
          werden Item, Foto, Zeitraum und Link, nie wer ausleiht. Rückgaben
          ersetzen den Post und verschwinden nach einer Woche.
        </p>
      </form>
      {set && (
        <Button
          variant="outline"
          className="h-11 justify-self-start"
          disabled={saving}
          onClick={remove}
        >
          Nicht mehr posten
        </Button>
      )}
    </div>
  )
}
