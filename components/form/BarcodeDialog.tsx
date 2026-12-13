import { CameraScanner } from "@components/CameraScanner"
import { Button } from "@components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@components/ui/dialog"
import { Input } from "@components/ui/input"
import { Label } from "@components/ui/label"
import { Loader2Icon, ScanBarcodeIcon } from "lucide-react"
import { useId, useState } from "react"
import { describeBarcodeFn } from "@/src/actions/aiActions"
import type { ItemSuggestion } from "@/src/lib/aiItemPrompt"
import { parseEan } from "@/src/lib/ean"
import { errorMessage } from "@/src/lib/errors"
import type { ItemFormData } from "@/src/lib/itemSchema"
import { readBarcode } from "./barcodeReader"

type Pictures = NonNullable<ItemFormData["pictures"]>

type State =
  | { kind: "idle" }
  | { kind: "looking"; ean: string }
  | { kind: "unknown"; ean: string }
  | { kind: "error"; message: string }

/**
 * Scans or takes a typed product barcode and hands what the AI makes of the
 * product to the form, as suggestions (UX-050)
 */
export function BarcodeDialog({
  pictures,
  onFound,
}: {
  /** Shown to the AI along with the product data */
  pictures: Pictures
  onFound: (suggestion: ItemSuggestion) => void
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState("")
  const [state, setState] = useState<State>({ kind: "idle" })
  const inputId = useId()

  const lookUp = async (text: string) => {
    const ean = parseEan(text)
    if (!ean) {
      setState({
        kind: "error",
        message: "Das ist keine gültige Barcode-Nummer (EAN).",
      })
      return
    }
    if (state.kind === "looking") return
    setState({ kind: "looking", ean })
    try {
      const result = await describeBarcodeFn({ data: { ean, pictures } })
      if (!result.found) {
        setState({ kind: "unknown", ean })
        return
      }
      onFound(result.suggestion)
      setOpen(false)
    } catch (error) {
      setState({
        kind: "error",
        message: errorMessage(
          error,
          "Der Barcode konnte nicht gesucht werden.",
        ),
      })
    }
  }

  const changeOpen = (next: boolean) => {
    setOpen(next)
    if (next) {
      setTyped("")
      setState({ kind: "idle" })
    }
  }

  const looking = state.kind === "looking"

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline">
          <ScanBarcodeIcon className="w-4 h-4 mr-2" />
          Barcode scannen
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Barcode scannen</DialogTitle>
          <DialogDescription>
            Halte den Strichcode der Verpackung in den Rahmen oder tippe die
            Nummer darunter ab.
          </DialogDescription>
        </DialogHeader>
        {open && (
          <CameraScanner
            read={readBarcode}
            frameWidth={1280}
            guideClassName="inset-x-[8%] inset-y-[32%]"
            missingHint="Hier gibt es keine Kamera. Tippe die Nummer unter dem Strichcode ab."
            onScan={(text) => {
              setTyped(text)
              void lookUp(text)
            }}
          />
        )}
        <form
          className="grid gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            // The dialog sits inside the item form in React's tree, and
            // React passes the submit on to it, saving the item
            event.stopPropagation()
            void lookUp(typed)
          }}
        >
          <Label htmlFor={inputId}>Barcode-Nummer</Label>
          <div className="flex gap-2">
            <Input
              id={inputId}
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder="z.B. 4006381333931"
            />
            <Button type="submit" disabled={looking || typed.trim() === ""}>
              {looking ? (
                <Loader2Icon className="w-4 h-4 animate-spin" />
              ) : (
                "Suchen"
              )}
            </Button>
          </div>
        </form>
        <div aria-live="polite">
          {looking && (
            <p className="text-sm text-muted-foreground">
              Suche {state.ean} und lasse die KI das Produkt beschreiben…
            </p>
          )}
          {state.kind === "unknown" && (
            <p className="text-sm font-medium text-warning">
              Zum Barcode {state.ean} ist kein Produkt bekannt. Das Formular
              bleibt, wie es ist.
            </p>
          )}
          {state.kind === "error" && (
            <p className="text-sm text-destructive">{state.message}</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
