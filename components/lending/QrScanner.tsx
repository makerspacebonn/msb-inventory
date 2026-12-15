import { CameraScanner, type CodeReader } from "@components/CameraScanner"
import jsQR from "jsqr"

const readQr: CodeReader = async ({ data, width, height }) =>
  jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data || null

/** Reads the QR codes on item labels with the back camera (LEND-011) */
export function QrScanner({
  onScan,
  missingHint = "Hier gibt es keine Kamera. Gib die Items unter „Meine Ausleihen“ einzeln zurück.",
}: {
  onScan: (text: string) => void
  /** What to do instead where there is no camera */
  missingHint?: string
}) {
  return (
    <CameraScanner onScan={onScan} read={readQr} missingHint={missingHint} />
  )
}
