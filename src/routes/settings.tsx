import { DiscordWebhookSetting } from "@components/DiscordWebhookSetting"
import { SynonymGroups } from "@components/SynonymGroups"
import { VisitorLocationsSwitch } from "@components/VisitorLocationsSwitch"
import { createFileRoute } from "@tanstack/react-router"
import {
  fetchDiscordWebhook,
  fetchSettings,
} from "@/src/actions/settingsActions"
import { fetchSynonymGroups } from "@/src/actions/synonymActions"
import { requireAdmin } from "@/src/lib/access"
import { titleHead } from "@/src/lib/pageTitle"

// What admins set for the whole app (PRIV-009)
export const Route = createFileRoute("/settings")({
  beforeLoad: ({ context }) => requireAdmin(context),
  loader: async () => {
    const [settings, synonyms, discord] = await Promise.all([
      fetchSettings(),
      fetchSynonymGroups(),
      fetchDiscordWebhook(),
    ])
    return { settings, synonyms, discord }
  },
  head: () => titleHead("Einstellungen"),
  component: SettingsPage,
})

function SettingsPage() {
  const { settings, synonyms, discord } = Route.useLoaderData()
  return (
    <div className="mx-auto grid max-w-128 gap-6">
      <h1 className="text-2xl font-bold">Einstellungen</h1>
      <section
        aria-labelledby="settings-visitors"
        className="grid gap-3 rounded-xl border bg-card p-4"
      >
        <h2 id="settings-visitors" className="text-lg font-semibold">
          Ohne Anmeldung
        </h2>
        <VisitorLocationsSwitch allowed={settings.visitorsSeeLocations} />
      </section>
      <section
        aria-labelledby="settings-synonyms"
        className="grid gap-3 rounded-xl border bg-card p-4"
      >
        <h2 id="settings-synonyms" className="text-lg font-semibold">
          Synonyme in der Suche
        </h2>
        <SynonymGroups groups={synonyms} />
      </section>
      <section
        aria-labelledby="settings-discord"
        className="grid gap-3 rounded-xl border bg-card p-4"
      >
        <h2 id="settings-discord" className="text-lg font-semibold">
          Ausleihen in Discord
        </h2>
        <DiscordWebhookSetting set={discord.set} />
      </section>
    </div>
  )
}
