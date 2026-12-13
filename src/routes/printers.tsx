import { Badge } from "@components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@components/ui/card"
import { createFileRoute } from "@tanstack/react-router"
import {
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bluetooth,
  BluetoothOff,
  CheckCircle2,
  Clock,
  Cpu,
  Loader2,
  Printer,
  Tag,
  Wifi,
  XCircle,
} from "lucide-react"
import { useEffect, useState } from "react"
import { fetchLabelPrinterStatus } from "@/src/actions/labelPrinterActions"
import { requireLogin } from "@/src/lib/access"
import { errorMessage } from "@/src/lib/errors"
import type {
  LabelPrinterSnapshot,
  LabelPrinterState,
} from "@/src/lib/labelPrinterMonitor"
import {
  isBatteryLow,
  isDeviceOnline,
  OFFLINE_AFTER_MS,
} from "@/src/lib/labelPrinterTargets"
import { titleHead } from "@/src/lib/pageTitle"
import { printerErrorMessage } from "@/src/lib/printerErrors"
import {
  type PrinterOverview,
  printerOverview,
  resultPrinterTitle,
} from "@/src/lib/printerOverview"

const REFRESH_MS = 5_000

export const Route = createFileRoute("/printers")({
  component: PrintersPage,
  beforeLoad: ({ context }) => requireLogin(context),
  loader: () => fetchLabelPrinterStatus(),
  head: () => titleHead("Labelprinter"),
})

function formatAge(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `vor ${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `vor ${m} min`
  const h = Math.floor(m / 60)
  // A kept status can be days old after a long downtime (PRINT-004)
  if (h >= 48) return `vor ${Math.floor(h / 24)} Tagen`
  return `vor ${h} h ${m % 60} min`
}

function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d} d ${h} h`
  if (h > 0) return `${h} h ${m} min`
  return `${m} min`
}

function wifiQuality(rssi: number): string {
  if (rssi >= -60) return "gut"
  if (rssi >= -70) return "ok"
  return "schwach"
}

function BatteryIcon({ level }: { level: number }) {
  if (isBatteryLow(level))
    return <BatteryLow className="w-4 h-4 text-warning" />
  if (level >= 60) return <BatteryFull className="w-4 h-4" />
  return <BatteryMedium className="w-4 h-4" />
}

function StatusRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span className="flex items-center gap-2 text-muted-foreground">
        {icon}
        {label}
      </span>
      <span className="font-medium text-right">{children}</span>
    </div>
  )
}

function PrinterSection({
  printer,
  serverTime,
}: {
  printer: PrinterOverview
  serverTime: number
}) {
  const { connected, battery, label, ready, lastChange } = printer
  return (
    <section
      aria-label={printer.title}
      className="rounded-lg border p-3 space-y-1"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold leading-tight">{printer.title}</h3>
          {printer.details && (
            <p className="text-sm text-muted-foreground">{printer.details}</p>
          )}
        </div>
        {/* Why not shows below: Bluetooth, roll, or the device offline */}
        <Badge variant={ready ? "default" : "outline"} className="shrink-0">
          {ready ? "Druckbereit" : "Nicht druckbereit"}
        </Badge>
      </div>
      <div className="divide-y">
        <StatusRow
          icon={
            connected === false ? (
              <BluetoothOff className="w-4 h-4" />
            ) : (
              <Bluetooth className="w-4 h-4" />
            )
          }
          label="Bluetooth"
        >
          <span
            className={connected === false ? "text-destructive" : undefined}
          >
            {connected === null
              ? "unbekannt"
              : connected
                ? "verbunden"
                : "getrennt"}
            {lastChange && (
              <span className="font-normal text-muted-foreground">
                {" "}
                · {lastChange.connected ? "verbunden" : "getrennt"}{" "}
                {formatAge(serverTime - lastChange.receivedAt)}
              </span>
            )}
          </span>
        </StatusRow>
        {battery !== null && (
          <StatusRow icon={<BatteryIcon level={battery} />} label="Akku">
            {isBatteryLow(battery) ? (
              // Charged before it's needed (PRINT-005)
              <span className="text-warning">{battery} %, bald laden</span>
            ) : (
              `${battery} %`
            )}
          </StatusRow>
        )}
        {connected !== false && (
          <StatusRow icon={<Tag className="w-4 h-4" />} label="Etikettenrolle">
            {label ? (
              <>
                {label.widthMm} × {label.heightMm} mm
                {label.widthPx !== undefined &&
                  label.heightPx !== undefined && (
                    <span className="block text-sm font-normal text-muted-foreground">
                      druckt {label.widthPx} × {label.heightPx} px
                      {label.dpi !== undefined && `, ${label.dpi} dpi`}
                    </span>
                  )}
              </>
            ) : (
              <span className="text-muted-foreground">nicht erkannt</span>
            )}
          </StatusRow>
        )}
      </div>
    </section>
  )
}

function DeviceCard({
  device,
  serverTime,
}: {
  device: LabelPrinterState
  serverTime: number
}) {
  const { status, statusReceivedAt, recentResults } = device
  const statusAge =
    statusReceivedAt !== null ? serverTime - statusReceivedAt : null
  const online = isDeviceOnline(statusReceivedAt, serverTime)
  const printers = printerOverview(device, serverTime)
  // Older firmware reports one printer, and its last contact, for the device
  const legacy = !status?.printers

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Printer className="w-5 h-5" />
            {device.device}
          </CardTitle>
          <Badge variant={online ? "default" : "destructive"}>
            {online ? "Online" : "Offline"}
          </Badge>
        </div>
        <CardDescription>
          {statusAge !== null
            ? `Letzte Statusmeldung ${formatAge(statusAge)}`
            : "Noch keine Statusmeldung"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {status && (
          <div className="space-y-3">
            {printers.map((printer) => (
              <PrinterSection
                key={printer.key}
                printer={printer}
                serverTime={serverTime}
              />
            ))}
          </div>
        )}

        {status && (
          <div className="divide-y">
            {legacy && status.lastSeen !== undefined && (
              <StatusRow
                icon={<Clock className="w-4 h-4" />}
                label="Letzter Druckerkontakt"
              >
                {formatAge(status.lastSeen * 1000)}
              </StatusRow>
            )}
            <StatusRow icon={<Wifi className="w-4 h-4" />} label="WLAN">
              {status.wifi} dBm ({wifiQuality(status.wifi)})
            </StatusRow>
            <StatusRow
              icon={<Cpu className="w-4 h-4" />}
              label="Freier Speicher"
            >
              {Math.round(status.heap / 1024)} KB
            </StatusRow>
            <StatusRow icon={<Clock className="w-4 h-4" />} label="Laufzeit">
              {formatUptime(status.uptime)}
            </StatusRow>
          </div>
        )}

        {recentResults.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold mb-2">Letzte Druckaufträge</h3>
            <ul className="space-y-1 text-sm">
              {recentResults.map((result) => {
                const printerName = resultPrinterTitle(device, result.printerId)
                return (
                  <li
                    key={`${result.receivedAt}-${result.printId ?? ""}`}
                    className="flex items-start gap-2"
                  >
                    {result.success ? (
                      <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-success" />
                    ) : (
                      <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-destructive" />
                    )}
                    <span className="min-w-0">
                      {printerName && (
                        <span className="font-medium">{printerName}: </span>
                      )}
                      {result.success
                        ? "Gedruckt"
                        : printerErrorMessage(result.error)}
                    </span>
                    <span className="ml-auto shrink-0 text-muted-foreground">
                      {formatAge(serverTime - result.receivedAt)}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function PrintersPage() {
  const initial = Route.useLoaderData()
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

  const waitingForFirstStatus =
    snapshot.monitorStartedAt !== null &&
    snapshot.serverTime - snapshot.monitorStartedAt < OFFLINE_AFTER_MS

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
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">MQTT-Broker:</span>
            <Badge
              variant={snapshot.brokerConnected ? "secondary" : "destructive"}
            >
              {snapshot.brokerConnected ? "verbunden" : "nicht verbunden"}
            </Badge>
            {/* Kept across restarts, so its age tells if it's still current (PRINT-004) */}
            {!snapshot.brokerConnected &&
              snapshot.brokerLastConnectedAt !== null && (
                <span className="text-muted-foreground">
                  zuletzt verbunden{" "}
                  {formatAge(
                    snapshot.serverTime - snapshot.brokerLastConnectedAt,
                  )}
                </span>
              )}
            {snapshot.brokerError && (
              <span className="text-destructive">
                {snapshot.brokerError}
                {snapshot.brokerErrorAt !== null &&
                  ` (${formatAge(snapshot.serverTime - snapshot.brokerErrorAt)})`}
              </span>
            )}
            {fetchError && (
              <span className="text-destructive">{fetchError}</span>
            )}
          </div>

          {snapshot.devices.length === 0 ? (
            <Card>
              <CardContent className="pt-6 flex items-center gap-2 text-sm text-muted-foreground">
                {waitingForFirstStatus ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Warte auf die erste Statusmeldung (Drucker melden sich alle
                    30 Sekunden)…
                  </>
                ) : (
                  "Keine Labelprinter gefunden."
                )}
              </CardContent>
            </Card>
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
