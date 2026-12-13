import { Loader2 } from "lucide-react"
import { useEffect, useState } from "react"
import { fetchLabelPrinterStatus } from "@/src/actions/labelPrinterActions"
import { errorMessage } from "@/src/lib/errors"
import {
  batteryNote,
  canPrint,
  isBatteryLow,
  labelPixelSize,
  listPrinterOptions,
  type PrinterOption,
  pickDefaultPrinter,
} from "@/src/lib/labelPrinterTargets"

const LAST_USED_KEY = "msb.labelPrinter.lastUsed"

export function rememberPrinter(option: PrinterOption) {
  try {
    localStorage.setItem(LAST_USED_KEY, option.key)
  } catch {
    // Private mode or storage full: the next print just preselects the first
  }
}

function readLastUsed(): string | null {
  try {
    return localStorage.getItem(LAST_USED_KEY)
  } catch {
    return null
  }
}

function printerName(option: PrinterOption, all: PrinterOption[]): string {
  if (option.name) return option.name
  const sameDevice = all.filter((o) => o.device === option.device).length
  if (sameDevice <= 1) return option.device
  return `${option.device} · ${option.model ?? option.printerId}`
}

function printerNotes(option: PrinterOption): string[] {
  const notes: string[] = []
  if (!option.online) notes.push("offline")
  else if (option.connected === false) notes.push("Drucker getrennt")
  else if (!labelPixelSize(option)) notes.push("Etikettengröße unbekannt")
  if (option.label)
    notes.push(`${option.label.widthMm} × ${option.label.heightMm} mm`)
  const battery = batteryNote(option.battery)
  if (battery) notes.push(battery)
  return notes
}

/** Said in the print dialog when the chosen printer needs charging (PRINT-005) */
export function LowBatteryWarning({
  printer,
}: {
  printer: PrinterOption | null
}) {
  if (!printer || !isBatteryLow(printer.battery)) return null
  return (
    <p role="status" className="text-sm font-medium text-warning">
      Der Akku des Druckers ist fast leer ({printer.battery} %). Bitte bald
      laden, sonst kann er mitten im Druck ausgehen.
    </p>
  )
}

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "loaded"; options: PrinterOption[] }

// Lists the label printers when the print dialog opens. With one usable
// printer it just names it; with several the user picks one
export function LabelPrinterChoice({
  selected,
  onSelect,
}: {
  selected: PrinterOption | null
  onSelect: (option: PrinterOption | null) => void
}) {
  const [state, setState] = useState<State>({ kind: "loading" })

  useEffect(() => {
    let cancelled = false
    fetchLabelPrinterStatus()
      .then((snapshot) => {
        if (cancelled) return
        const options = listPrinterOptions(
          snapshot.devices,
          snapshot.serverTime,
        )
        setState({ kind: "loaded", options })
        onSelect(pickDefaultPrinter(options, readLastUsed()))
      })
      .catch((error) => {
        if (cancelled) return
        setState({
          kind: "error",
          message: errorMessage(error, "Drucker konnten nicht geladen werden"),
        })
        onSelect(null)
      })
    return () => {
      cancelled = true
    }
  }, [onSelect])

  if (state.kind === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" />
        Suche Labeldrucker…
      </p>
    )
  }
  if (state.kind === "error") {
    return <p className="text-sm text-destructive">{state.message}</p>
  }

  const { options } = state
  const usable = options.filter(canPrint)
  if (usable.length === 0) {
    return (
      <p className="text-sm text-destructive">
        {options.length === 0
          ? "Kein Labeldrucker gefunden."
          : "Kein Labeldrucker ist bereit."}
      </p>
    )
  }

  if (options.length === 1 && selected) {
    const notes = printerNotes(selected)
    return (
      <div className="space-y-2">
        <p className="text-sm">
          Drucker:{" "}
          <span className="font-medium">{printerName(selected, options)}</span>
          {notes.length > 0 && (
            <span className="text-muted-foreground"> ({notes.join(", ")})</span>
          )}
        </p>
        <LowBatteryWarning printer={selected} />
      </div>
    )
  }

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium mb-2">Drucker</legend>
      {options.map((option) => {
        const notes = printerNotes(option)
        return (
          <label
            key={option.key}
            className="flex min-h-11 items-center gap-2 text-sm has-[:disabled]:opacity-50"
          >
            <input
              type="radio"
              className="size-5 shrink-0"
              name="label-printer"
              value={option.key}
              checked={selected?.key === option.key}
              disabled={!canPrint(option)}
              onChange={() => onSelect(option)}
            />
            <span className="font-medium">{printerName(option, options)}</span>
            {notes.length > 0 && (
              <span className="text-muted-foreground">
                ({notes.join(", ")})
              </span>
            )}
          </label>
        )
      })}
      <LowBatteryWarning printer={selected} />
    </fieldset>
  )
}
