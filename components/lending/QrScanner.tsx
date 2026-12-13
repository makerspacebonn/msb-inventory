import jsQR from "jsqr"
import { useEffect, useRef, useState } from "react"

/** How often a frame is read; enough to feel instant, light on a phone */
const EVERY_MS = 250
/** The same label is reported again only after this */
const REPEAT_MS = 3000

type CameraProblem = "denied" | "insecure" | "missing"
type CameraState = "starting" | "on" | CameraProblem

/** What to do when there's no camera picture */
const CAMERA_PROBLEMS: Record<CameraProblem, string> = {
  denied:
    "Die Kamera ist nicht erlaubt. Erlaube sie in den Einstellungen des Browsers für diese Seite und lade sie neu.",
  // Browsers offer the camera only over https (or on localhost)
  insecure:
    "Die Kamera geht nur über eine sichere Verbindung (https). Öffne das Inventar über seine https-Adresse.",
  missing:
    "Hier gibt es keine Kamera. Gib die Items unter „Meine Ausleihen“ einzeln zurück.",
}

/** The QR code in the current frame, read from a smaller copy of it */
function readFrame(
  frame: HTMLVideoElement,
  canvas: HTMLCanvasElement,
): string | null {
  if (frame.readyState < frame.HAVE_CURRENT_DATA) return null
  // Smaller frames are read faster, and labels still fill enough of them
  const scale = Math.min(1, 640 / frame.videoWidth)
  canvas.width = Math.round(frame.videoWidth * scale)
  canvas.height = Math.round(frame.videoHeight * scale)
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context || canvas.width === 0) return null
  context.drawImage(frame, 0, 0, canvas.width, canvas.height)
  const { data, width, height } = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  )
  const code = jsQR(data, width, height, { inversionAttempts: "dontInvert" })
  return code?.data || null
}

/** Opens the back camera, or says why it can't */
async function openCamera(): Promise<MediaStream | CameraProblem> {
  if (!window.isSecureContext) return "insecure"
  if (!navigator.mediaDevices?.getUserMedia) return "missing"
  try {
    return await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false,
    })
  } catch (error) {
    return error instanceof DOMException && error.name === "NotAllowedError"
      ? "denied"
      : "missing"
  }
}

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
      const text = video.current && readFrame(video.current, canvas)
      if (!text) return
      const now = Date.now()
      if (now - (seen.get(text) ?? 0) < REPEAT_MS) return
      seen.set(text, now)
      report.current(text)
    }

    const start = async () => {
      const opened = await openCamera()
      if (typeof opened === "string") return setState(opened)
      stream = opened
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
      {state in CAMERA_PROBLEMS && (
        <p role="alert" className="font-medium text-warning">
          {CAMERA_PROBLEMS[state as keyof typeof CAMERA_PROBLEMS]}
        </p>
      )}
    </div>
  )
}
