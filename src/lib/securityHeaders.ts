/**
 * Security headers for every response. Kept free of framework imports, so
 * both servers (`src/server.ts` for pages and server functions, `server.ts`
 * for static files in production) and tests can use it.
 */

/** Request header that carries the per-request nonce to `getRouter` */
export const NONCE_HEADER = "x-msb-csp-nonce"

/** A fresh random value for one response's inline scripts */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...bytes))
}

export function securityHeaders({
  nonce,
  production,
}: {
  nonce: string
  production: boolean
}): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // The photo search and item photos use the camera; nothing else is needed
    "Permissions-Policy":
      "camera=(self), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
  }
  // In development Vite injects inline scripts without a nonce, and the app
  // runs over http, so these two only apply to the production build
  if (production) {
    headers["Content-Security-Policy"] = [
      "default-src 'self'",
      // The barcode reader is WebAssembly (UX-050); this allows only that,
      // not eval of JavaScript
      `script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval'`,
      // React style attributes (marker positions) and toast styles
      "style-src 'self' 'unsafe-inline'",
      // Camera photos, cropping previews and QR codes are data: or blob: URLs
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "worker-src 'self' blob:",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; ")
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
  }
  return headers
}
