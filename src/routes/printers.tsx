import { DeviceCard } from "@components/printers/DeviceCard"
import { Badge } from "@components/ui/badge"
import { Card, CardContent } from "@components/ui/card"
import { createFileRoute } from "@tanstack/react-router"
import { Loader2 } from "lucide-react"
import { useEffect, useState } from "react"
import { fetchLabelPrinterStatus } from "@/src/actions/labelPrinterActions"
import { requireLogin } from "@/src/lib/access"
import { errorMessage } from "@/src/lib/errors"
import type { LabelPrinterSnapshot } from "@/src/lib/labelPrinterMonitor"
import { OFFLINE_AFTER_MS } from "@/src/lib/labelPrinterTargets"
import { titleHead } from "@/src/lib/pageTitle"
import { formatAge } from "@/src/lib/printerStatusText"

const REFRESH_MS = 5_000

export const Route = createFileRoute("/printers")({
  component: PrintersPage,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: () => fetchLabelPrinterStatus(),
  head: () => titleHead("Labelprinter"),
})

/** The latest snapshot, fetched again every few seconds */
function useRefreshedSnapshot(initial: LabelPrinterSnapshot) {
  const [snapshot, setSnapshot] = useState<LabelPrinterSnapshot>(initial)
  const [fetchError, setFetchError] = useState<string | null>(null)

  useEffect(() => {
    const interval = setInterval(async () => {
      try {
        setSnapshot(await fetchLabelPrinterStatus())
        setFetchError(null)
      } catch (error) {
        setFetchError(errorMessage(error, "Aktualisierung fehlgeschlagen"))
      }
    }, REFRESH_MS)
    return () => clearInterval(interval)
  }, [])

  return { snapshot, fetchError }
}

function PrintersPage() {
  const { snapshot, fetchError } = useRefreshedSnapshot(Route.useLoaderData())

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Labelprinter</h1>
        <p className="text-sm text-muted-foreground">
          Aktualisiert sich automatisch alle {REFRESH_MS / 1000} Sekunden.
        </p>
      </div>

      {!snapshot.configured ? (
        <Card>
          <CardContent className="pt-6 text-sm">
            MQTT ist nicht konfiguriert (<code>MQTT_BROKER_URL</code> fehlt).
          </CardContent>
        </Card>
      ) : (
        <>
          <BrokerStatus snapshot={snapshot} fetchError={fetchError} />
          {snapshot.devices.length === 0 ? (
            <NoDevices snapshot={snapshot} />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {snapshot.devices.map((printer) => (
                <DeviceCard
                  key={printer.device}
                  device={printer}
                  serverTime={snapshot.serverTime}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/** Whether the app is connected to the MQTT broker, and the last error */
function BrokerStatus({
  snapshot,
  fetchError,
}: {
  snapshot: LabelPrinterSnapshot
  fetchError: string | null
}) {
  const { serverTime, brokerConnected, brokerLastConnectedAt } = snapshot
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">MQTT-Broker:</span>
      <Badge variant={brokerConnected ? "secondary" : "destructive"}>
        {brokerConnected ? "verbunden" : "nicht verbunden"}
      </Badge>
      {/* Kept across restarts, so its age tells if it's still current (PRINT-004) */}
      {!brokerConnected && brokerLastConnectedAt !== null && (
        <span className="text-muted-foreground">
          zuletzt verbunden {formatAge(serverTime - brokerLastConnectedAt)}
        </span>
      )}
      {snapshot.brokerError && (
        <span className="text-destructive">
          {snapshot.brokerError}
          {snapshot.brokerErrorAt !== null &&
            ` (${formatAge(serverTime - snapshot.brokerErrorAt)})`}
        </span>
      )}
      {fetchError && <span className="text-destructive">{fetchError}</span>}
    </div>
  )
}

function NoDevices({ snapshot }: { snapshot: LabelPrinterSnapshot }) {
  const waitingForFirstStatus =
    snapshot.monitorStartedAt !== null &&
    snapshot.serverTime - snapshot.monitorStartedAt < OFFLINE_AFTER_MS
  return (
    <Card>
      <CardContent className="pt-6 flex items-center gap-2 text-sm text-muted-foreground">
        {waitingForFirstStatus ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Warte auf die erste Statusmeldung (Drucker melden sich alle 30
            Sekunden)…
          </>
        ) : (
          "Keine Labelprinter gefunden."
        )}
      </CardContent>
    </Card>
  )
}
