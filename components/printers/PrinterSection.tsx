import { Badge } from "@components/ui/badge"
import {
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  Bluetooth,
  BluetoothOff,
  Tag,
} from "lucide-react"
import { isBatteryLow, type LabelSize } from "@/src/lib/labelPrinterTargets"
import type { PrinterOverview } from "@/src/lib/printerOverview"
import { connectionText, formatAge } from "@/src/lib/printerStatusText"
import { StatusRow } from "./StatusRow"

/** One printer of a device: whether it can print, and why not */
export function PrinterSection({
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
        <BluetoothRow
          connected={connected}
          lastChange={lastChange}
          serverTime={serverTime}
        />
        {battery !== null && <BatteryRow level={battery} />}
        {connected !== false && <RollRow label={label} />}
      </div>
    </section>
  )
}

function BluetoothRow({
  connected,
  lastChange,
  serverTime,
}: Pick<PrinterOverview, "connected" | "lastChange"> & {
  serverTime: number
}) {
  return (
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
      <span className={connected === false ? "text-destructive" : undefined}>
        {connectionText(connected)}
        {lastChange && (
          <span className="font-normal text-muted-foreground">
            {" "}
            · {connectionText(lastChange.connected)}{" "}
            {formatAge(serverTime - lastChange.receivedAt)}
          </span>
        )}
      </span>
    </StatusRow>
  )
}

function BatteryIcon({ level }: { level: number }) {
  if (isBatteryLow(level))
    return <BatteryLow className="w-4 h-4 text-warning" />
  if (level >= 60) return <BatteryFull className="w-4 h-4" />
  return <BatteryMedium className="w-4 h-4" />
}

function BatteryRow({ level }: { level: number }) {
  return (
    <StatusRow icon={<BatteryIcon level={level} />} label="Akku">
      {isBatteryLow(level) ? (
        // Charged before it's needed (PRINT-005)
        <span className="text-warning">{level} %, bald laden</span>
      ) : (
        `${level} %`
      )}
    </StatusRow>
  )
}

function RollRow({ label }: { label: LabelSize | null }) {
  return (
    <StatusRow icon={<Tag className="w-4 h-4" />} label="Etikettenrolle">
      {label ? (
        <>
          {label.widthMm} × {label.heightMm} mm
          {label.widthPx !== undefined && label.heightPx !== undefined && (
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
  )
}
