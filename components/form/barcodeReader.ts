// Reads product barcodes (UX-050) with zxing-wasm, as browsers differ in
// what they read themselves (Safari has no BarcodeDetector). Loaded only
// when the scanner opens; the WebAssembly file is served by the app itself,
// not from the library's default CDN
import type { CodeReader } from "@components/CameraScanner"
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url"

let reader: Promise<typeof import("zxing-wasm/reader")> | null = null

function loadReader() {
  reader ??= import("zxing-wasm/reader").then((zxing) => {
    zxing.prepareZXingModule({
      overrides: {
        locateFile: (file, prefix) =>
          file.endsWith(".wasm") ? wasmUrl : prefix + file,
      },
    })
    return zxing
  })
  return reader
}

export const readBarcode: CodeReader = async (frame) => {
  const { readBarcodes } = await loadReader()
  const [result] = await readBarcodes(frame, {
    formats: ["EAN13", "EAN8", "UPCA", "UPCE"],
    tryHarder: true,
    maxNumberOfSymbols: 1,
  })
  return result?.isValid ? result.text : null
}
