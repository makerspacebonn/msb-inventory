// German messages for the errors the label printer firmware returns in
// `{device}/result`. Each says what the user can do; errors the user can't
// fix themselves keep the firmware's text for whoever looks into it.
// Error list: LabelPrinter-esp/MQTT_PROTOCOL.md (verified 2026-12-03)
// A Map, so firmware text like "constructor" can't hit an object built-in
const MESSAGES: ReadonlyMap<string, string> = new Map([
  [
    "printer not ready",
    "Der Drucker ist noch beschäftigt. Bitte in ein paar Sekunden erneut drucken.",
  ],
  [
    "bitmap size mismatch",
    "Die Etikettenrolle wurde gewechselt. Bitte den Druckdialog neu öffnen und erneut drucken.",
  ],
  [
    "printer not connected",
    "Der Drucker ist nicht verbunden. Bitte prüfen, ob er eingeschaltet ist, und erneut drucken.",
  ],
  [
    "no paper",
    "Im Drucker sind keine Etiketten mehr. Bitte eine Rolle einlegen.",
  ],
])

export function printerErrorMessage(firmwareError: string | undefined): string {
  if (!firmwareError) return "Der Drucker hat das Label nicht gedruckt."
  return (
    MESSAGES.get(firmwareError) ??
    `Der Drucker hat das Label nicht gedruckt (${firmwareError}).`
  )
}
