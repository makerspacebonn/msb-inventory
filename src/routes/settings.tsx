import { VisitorLocationsSwitch } from "@components/VisitorLocationsSwitch"
import { createFileRoute } from "@tanstack/react-router"
import { fetchSettings } from "@/src/actions/settingsActions"
import { requireAdmin } from "@/src/lib/access"
import { titleHead } from "@/src/lib/pageTitle"

// What admins set for the whole app (PRIV-009)
export const Route = createFileRoute("/settings")({
  beforeLoad: ({ context }) => requireAdmin(context),
  loader: () => fetchSettings(),
  head: () => titleHead("Einstellungen"),
  component: SettingsPage,
})

function SettingsPage() {
  const settings = Route.useLoaderData()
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
    </div>
  )
}
