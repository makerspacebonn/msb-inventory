import { CameraScanner, type CodeReader } from "@components/CameraScanner"
import jsQR from "jsqr"

const readQr: CodeReader = async ({ data, width, height }) =>
  jsQR(data, width, height, { inversionAttempts: "dontInvert" })?.data || null

/** Reads the QR codes on item labels with the back camera (LEND-011) */
export function QrScanner({ onScan }: { onScan: (text: string) => void }) {
  return (
    <CameraScanner
      onScan={onScan}
      read={readQr}
      missingHint="Hier gibt es keine Kamera. Gib die Items unter „Meine Ausleihen“ einzeln zurück."
    />
  )
}
