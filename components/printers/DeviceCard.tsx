import { Badge } from "@components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@components/ui/card"
import { CheckCircle2, Clock, Cpu, Printer, Wifi, XCircle } from "lucide-react"
import type {
  LabelPrinterState,
  PrintResult,
} from "@/src/lib/labelPrinterMonitor"
import {
  isDeviceOnline,
  type PrinterStatus,
} from "@/src/lib/labelPrinterTargets"
import { printerErrorMessage } from "@/src/lib/printerErrors"
import { printerOverview, resultPrinterTitle } from "@/src/lib/printerOverview"
import {
  formatAge,
  formatUptime,
  wifiQuality,
} from "@/src/lib/printerStatusText"
import { PrinterSection } from "./PrinterSection"
import { StatusRow } from "./StatusRow"

/** A label printer device: its printers, its own state, and recent jobs */
export function DeviceCard({
  device,
  serverTime,
}: {
  device: LabelPrinterState
  serverTime: number
}) {
  const { status, recentResults } = device
  return (
    <Card>
      <DeviceHeader device={device} serverTime={serverTime} />
      <CardContent className="space-y-4">
        {status && (
          <div className="space-y-3">
            {printerOverview(device, serverTime).map((printer) => (
              <PrinterSection
                key={printer.key}
                printer={printer}
                serverTime={serverTime}
              />
            ))}
          </div>
        )}
        {status && <DeviceStatusRows status={status} />}
        {recentResults.length > 0 && (
          <RecentPrintJobs device={device} serverTime={serverTime} />
        )}
      </CardContent>
    </Card>
  )
}

/** Name, online badge, and the age of the last status message */
function DeviceHeader({
  device,
  serverTime,
}: {
  device: LabelPrinterState
  serverTime: number
}) {
  const { statusReceivedAt } = device
  const online = isDeviceOnline(statusReceivedAt, serverTime)
  return (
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
        {statusReceivedAt !== null
          ? `Letzte Statusmeldung ${formatAge(serverTime - statusReceivedAt)}`
          : "Noch keine Statusmeldung"}
      </CardDescription>
    </CardHeader>
  )
}

/** The device's own state: Wi-Fi, memory, run time */
function DeviceStatusRows({ status }: { status: PrinterStatus }) {
  // Older firmware reports one printer, and its last contact, for the device
  const legacy = !status.printers
  return (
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
      <StatusRow icon={<Cpu className="w-4 h-4" />} label="Freier Speicher">
        {Math.round(status.heap / 1024)} KB
      </StatusRow>
      <StatusRow icon={<Clock className="w-4 h-4" />} label="Laufzeit">
        {formatUptime(status.uptime)}
      </StatusRow>
    </div>
  )
}

function RecentPrintJobs({
  device,
  serverTime,
}: {
  device: LabelPrinterState
  serverTime: number
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold mb-2">Letzte Druckaufträge</h3>
      <ul className="space-y-1 text-sm">
        {device.recentResults.map((result) => (
          <PrintJob
            key={`${result.receivedAt}-${result.printId ?? ""}`}
            result={result}
            printerName={resultPrinterTitle(device, result.printerId)}
            serverTime={serverTime}
          />
        ))}
      </ul>
    </div>
  )
}

function PrintJob({
  result,
  printerName,
  serverTime,
}: {
  result: PrintResult
  printerName: string | null
  serverTime: number
}) {
  return (
    <li className="flex items-start gap-2">
      {result.success ? (
        <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-success" />
      ) : (
        <XCircle className="w-4 h-4 mt-0.5 shrink-0 text-destructive" />
      )}
      <span className="min-w-0">
        {printerName && <span className="font-medium">{printerName}: </span>}
        {result.success ? "Gedruckt" : printerErrorMessage(result.error)}
      </span>
      <span className="ml-auto shrink-0 text-muted-foreground">
        {formatAge(serverTime - result.receivedAt)}
      </span>
    </li>
  )
}
