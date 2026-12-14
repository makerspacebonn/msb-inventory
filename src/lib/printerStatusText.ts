/** How long ago something happened, e.g. "vor 5 min" */
export function formatAge(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `vor ${s} s`
  const m = Math.floor(s / 60)
  if (m < 60) return `vor ${m} min`
  const h = Math.floor(m / 60)
  // A kept status can be days old after a long downtime (PRINT-004)
  if (h >= 48) return `vor ${Math.floor(h / 24)} Tagen`
  return `vor ${h} h ${m % 60} min`
}

/** How long a device has been running, e.g. "2 d 3 h" */
export function formatUptime(seconds: number): string {
  const d = Math.floor(seconds / 86400)
  const h = Math.floor((seconds % 86400) / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  if (d > 0) return `${d} d ${h} h`
  if (h > 0) return `${h} h ${m} min`
  return `${m} min`
}

/** The Wi-Fi signal strength in words */
export function wifiQuality(rssi: number): string {
  if (rssi >= -60) return "gut"
  if (rssi >= -70) return "ok"
  return "schwach"
}

/** The Bluetooth state; null = not reported */
export function connectionText(connected: boolean | null): string {
  if (connected === null) return "unbekannt"
  return connected ? "verbunden" : "getrennt"
}
