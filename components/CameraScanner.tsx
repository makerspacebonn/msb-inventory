import { useEffect, useRef, useState } from "react"

/** How often a frame is read; enough to feel instant, light on a phone */
const EVERY_MS = 250
/** The same code is reported again only after this */
const REPEAT_MS = 3000

type CameraProblem = "denied" | "insecure" | "missing"
type CameraState = "starting" | "on" | CameraProblem

/** What to do when there's no camera picture; `missing` says what instead */
const CAMERA_PROBLEMS: Record<Exclude<CameraProblem, "missing">, string> = {
  denied:
    "Die Kamera ist nicht erlaubt. Erlaube sie in den Einstellungen des Browsers für diese Seite und lade sie neu.",
  // Browsers offer the camera only over https (or on localhost)
  insecure:
    "Die Kamera geht nur über eine sichere Verbindung (https). Öffne das Inventar über seine https-Adresse.",
}

/** Reads a code from one camera frame */
export type CodeReader = (frame: ImageData) => Promise<string | null>

/** The current frame, as a smaller copy that is read faster */
function grabFrame(
  frame: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxWidth: number,
): ImageData | null {
  if (frame.readyState < frame.HAVE_CURRENT_DATA) return null
  const scale = Math.min(1, maxWidth / frame.videoWidth)
  canvas.width = Math.round(frame.videoWidth * scale)
  canvas.height = Math.round(frame.videoHeight * scale)
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context || canvas.width === 0) return null
  context.drawImage(frame, 0, 0, canvas.width, canvas.height)
  return context.getImageData(0, 0, canvas.width, canvas.height)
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
 * Shows the back camera and reports every code `read` finds in it (LEND-011,
 * UX-050). Runs until it leaves the page; the camera is switched off then
 */
export function CameraScanner({
  onScan,
  read,
  missingHint,
  frameWidth = 640,
  guideClassName = "inset-[15%]",
  frameClassName = "w-full",
}: {
  onScan: (text: string) => void
  read: CodeReader
  /** What to do instead when there is no camera */
  missingHint: string
  /** Frames are scaled down to this width before reading */
  frameWidth?: number
  /** Where the code is held: the guide's position in the picture */
  guideClassName?: string
  /** The picture's size; square, as wide as it may be by default */
  frameClassName?: string
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<CameraState>("starting")
  const report = useRef(onScan)
  report.current = onScan
  const reader = useRef(read)
  reader.current = read

  useEffect(() => {
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setInterval> | undefined
    let stopped = false
    let reading = false
    const canvas = document.createElement("canvas")
    const seen = new Map<string, number>()

    const readOnce = async () => {
      // A slow read (e.g. the first, while the decoder loads) isn't stacked
      if (reading || !video.current) return
      const frame = grabFrame(video.current, canvas, frameWidth)
      if (!frame) return
      reading = true
      const text = await reader.current(frame).catch(() => null)
      reading = false
      if (!text || stopped) return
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
      timer = setInterval(readOnce, EVERY_MS)
    }
    void start()

    return () => {
      stopped = true
      clearInterval(timer)
      for (const track of stream?.getTracks() ?? []) track.stop()
    }
  }, [frameWidth])

  const problem =
    state === "missing"
      ? missingHint
      : state === "denied" || state === "insecure"
        ? CAMERA_PROBLEMS[state]
        : null

  return (
    <div className="grid gap-2">
      <div
        className={`relative aspect-square overflow-hidden rounded-2xl bg-black ${frameClassName}`}
      >
        <video
          ref={video}
          className="size-full object-cover"
          muted
          playsInline
          aria-label="Kamerabild"
        />
        {state === "on" && (
          // Where to hold the code
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute rounded-xl border-4 border-white/80 ${guideClassName}`}
          />
        )}
      </div>
      {state === "starting" && (
        <p className="text-muted-foreground">Kamera wird gestartet …</p>
      )}
      {problem && (
        <p role="alert" className="font-medium text-warning">
          {problem}
        </p>
      )}
    </div>
  )
}
