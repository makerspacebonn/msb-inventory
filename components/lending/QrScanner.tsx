import jsQR from "jsqr"
import { useEffect, useRef, useState } from "react"

/** How often a frame is read; enough to feel instant, light on a phone */
const EVERY_MS = 250
/** The same label is reported again only after this */
const REPEAT_MS = 3000

type CameraState = "starting" | "on" | "denied" | "insecure" | "missing"

/**
 * Shows the back camera and reports every QR code it reads (LEND-011).
 * Runs until it leaves the page; the camera is switched off then
 */
export function QrScanner({ onScan }: { onScan: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<CameraState>("starting")
  const report = useRef(onScan)
  report.current = onScan

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | undefined
    let stopped = false
    const canvas = document.createElement("canvas")
    const seen = new Map<string, number>()

    const read = () => {
      const frame = video.current
      if (!frame || frame.readyState < frame.HAVE_CURRENT_DATA) return
      // Smaller frames are read faster, and labels still fill enough of them
      const scale = Math.min(1, 640 / frame.videoWidth)
      canvas.width = Math.round(frame.videoWidth * scale)
      canvas.height = Math.round(frame.videoHeight * scale)
      const context = canvas.getContext("2d", { willReadFrequently: true })
      if (!context || canvas.width === 0) return
      context.drawImage(frame, 0, 0, canvas.width, canvas.height)
      const { data, width, height } = context.getImageData(
        0,
        0,
        canvas.width,
        canvas.height,
      )
      const code = jsQR(data, width, height, {
        inversionAttempts: "dontInvert",
      })
      if (!code?.data) return
      const now = Date.now()
      if (now - (seen.get(code.data) ?? 0) < REPEAT_MS) return
      seen.set(code.data, now)
      report.current(code.data)
    }

    const start = async () => {
      // Browsers offer the camera only over https (or on localhost)
      if (!window.isSecureContext) return setState("insecure")
      if (!navigator.mediaDevices?.getUserMedia) return setState("missing")
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        })
      } catch (error) {
        const denied =
          error instanceof DOMException && error.name === "NotAllowedError"
        return setState(denied ? "denied" : "missing")
      }
      if (stopped || !video.current) {
        for (const track of stream.getTracks()) track.stop()
        return
      }
      video.current.srcObject = stream
      await video.current.play().catch(() => null)
      setState("on")
      timer = setInterval(read, EVERY_MS)
    }
    void start()

    return () => {
      stopped = true
      clearInterval(timer)
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
  }, [])

  return (
    <div className="grid gap-2">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-black">
        <video
          ref={video}
          className="size-full object-cover"
          muted
          playsInline
          aria-label="Kamerabild"
        />
        {state === "on" && (
          // Where to hold the label
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-[15%] rounded-xl border-4 border-white/80"
          />
        )}
      </div>
      {state === "starting" && (
        <p className="text-muted-foreground">Kamera wird gestartet …</p>
      )}
      {state === "denied" && (
        <p role="alert" className="font-medium text-warning">
          Die Kamera ist nicht erlaubt. Erlaube sie in den Einstellungen des
          Browsers für diese Seite und lade sie neu.
        </p>
      )}
      {state === "insecure" && (
        <p role="alert" className="font-medium text-warning">
          Die Kamera geht nur über eine sichere Verbindung (https). Öffne das
          Inventar über seine https-Adresse.
        </p>
      )}
      {state === "missing" && (
        <p role="alert" className="font-medium text-warning">
          Hier gibt es keine Kamera. Gib die Items unter „Meine Ausleihen“
          einzeln zurück.
        </p>
      )}
    </div>
  )
}
