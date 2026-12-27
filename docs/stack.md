# Stack: "for X, use Y"

Add a row **in the same commit** that adds the dependency. When something is replaced, update its row (don't leave both). Versions live in `package.json`; this file records the choice and why.
Last reviewed: 2026-11-12

| For… | Use | Not | Why | Since |
|---|---|---|---|---|
| runtime / package manager | Bun (`oven/bun:*-alpine`, digest-pinned) | npm, npx, pnpm, yarn | one tool; lockfile parity with Docker | |
| app framework | TanStack Start (React 19, file routes, `createServerFn`), Vite | bun-react-tailwind / Elysia (the starting point) | type-safe RPC, SSR | |
| fonts | IBM Plex Sans + IBM Plex Mono via `@fontsource/*`, imported in `src/styles.css` (SIL OFL 1.1) | Google Fonts CDN, system fonts | MakerSpace Bonn styleguide font; self-hosted so no third-party request ([Datenschutz](Datenschutz.md)) | 2026-11-21 |
| forms | @tanstack/react-form | | | |
| UI | Tailwind v4, shadcn/ui (Radix), lucide-react, sonner (toasts); light/dark via own `src/lib/theme.ts` (next-themes removed 2026-12-04: its inline script trips React 19, ScriptOnce does the same) | | shadcn MCP in `.mcp.json` | |
| DB | PostgreSQL + Drizzle ORM / drizzle-kit, `pg` driver | | | |
| auth | better-auth with Kanidm via generic OIDC | the earlier Discord OAuth / hand-made JWT cookies | sessions, RBAC (admin plugin), account linking; see [runtime-traps](runtime-traps.md#better-auth-and-oidc-kanidm) | 2026-01-17 |
| validation | zod 4 | | | |
| errors | `AppError` (`src/lib/errors.ts`), shown with `showError` / `errorMessage` | raw `error.message` in the UI | | |
| server logs | own `src/lib/log.ts` (about 200 lines); see [Logs.md](Logs.md) | `console.*` (Biome `noConsole`), pino | readable lines instead of JSON, as they are read with `docker logs`; what matters is removing personal data, which pino leaves to each caller | 2026-12-09 |
| AI item description, photo search | any provider with the OpenAI chat completions API, called with `fetch` (`src/lib/aiClient.ts`); setup in [AI.md](AI.md) | provider SDKs (`@google/generative-ai` until 2026-12-08) | one client for cloud and own models, with fallback; see [DECISIONS.md](DECISIONS.md) | 2026-12-08 |
| date picker | `react-day-picker` 10 in `components/ui/calendar.tsx` (own shadcn-style wrapper, German locale, Bonn time zone) | native `datetime-local` (iPhone ignores `min`/`max` in its picker), the shadcn CLI (it also added unrelated packages such as `cn`) | only allowed days can be chosen, on every device; accessible grid with keyboard support | 2026-12-13 |
| image upload | `browser-image-compression` + `react-easy-crop` on the client, sent as base64; `sharp` on the server | | | |
| labels / QR | `qrcode`, `qrcode.react`, `jspdf`; MQTT (`mqtt`) to the label printer | | | |
| AI assistants changing the inventory (MCP server) | `@modelcontextprotocol/sdk`, its web-standard Streamable HTTP transport, stateless, at `/api/mcp` (`src/mcp/inventoryServer.ts`) | a hand-written JSON-RPC endpoint; OAuth for MCP (needs an authorization server in the app) | the official SDK keeps up with the protocol and checks tool inputs with zod 4; its Express and Hono transports come along as dependencies but aren't used; personal tokens instead of OAuth (decided 2026-12-13, AI-006) | 2026-12-13 |
| reading QR labels with the camera | `jsqr` on video frames (`components/lending/QrScanner.tsx`, camera in `components/CameraScanner.tsx`) | `barcode-detector`/`zxing-wasm` (WebAssembly needs `wasm-unsafe-eval` in the CSP and loads from a CDN by default), the browser's `BarcodeDetector` (not in Safari) | plain JS without dependencies, same on every phone; the QR format doesn't change, so its last release (2021) is no concern; returning by scan (LEND-011) | 2026-12-13 |
| reading product barcodes (EAN/UPC) with the camera | `zxing-wasm` (reader build only, loaded when the scanner opens; the `.wasm` is served by the app, not the CDN) | `jsqr` (QR only), the browser's `BarcodeDetector` (not in Safari), `barcode-detector` (ponyfill around the same `zxing-wasm`) | reads EAN-13/8 and UPC on every phone; needs `'wasm-unsafe-eval'` in the CSP, which allows WebAssembly only, not `eval`; item details from a barcode (UX-050) | 2026-12-14 |
| product data for a barcode | UPCitemdb's free API (`src/lib/productLookup.ts`, `PRODUCT_LOOKUP_URL`) | Open Food/Products Facts (knew none of the tested tools and electronics, and gave a food product for a pen), OpenGTINDB (needs a registered key) | no key, knew the Arduino Uno and a Raspberry Pi camera (checked 2026-12-14); 100 lookups a day per server; titles often English, so the AI writes the German details (UX-050) | 2026-12-14 |
| backup archives | `yazl` / `yauzl` | | | |
| server templates | `eta` | | | |
| lint + format | Biome 2 (`biome.json`) | eslint, prettier | one fast tool | |
| unit tests | vitest (`bun run test`) | `bun test` (Bun's runner conflicts with Playwright) | | |
| property tests | fast-check (dev) | hand-written random loops | generates and shrinks inputs, works inside vitest; first used for the changelog word comparison (ARCH-018) | 2026-12-14 |
| sending email | nodemailer over SMTP (`src/lib/mailer.ts`, `SMTP_URL`/`MAIL_FROM`) | a mail API service (Resend, Postmark) | works with the association's own mailbox, no extra account; reminder emails (LEND-007) | 2026-12-13 |
| emails in tests | Mailpit (`axllent/mailpit`, digest-pinned) in `docker-compose.e2e.yml`, read over its API | mocking the mailer in e2e | real SMTP, real messages to assert on | 2026-12-13 |
| e2e | Playwright in Docker (`bun run test:e2e`, `docker-compose.e2e.yml`) | local browsers | hermetic, same as CI | |
| running the app as a non-root user | `su-exec` (Alpine package) in `run.sh` | `USER` in the Dockerfile, BusyBox `su`/`setpriv` | the container starts as root only to hand the data folder to `bun` (older versions wrote it as root), then execs the app as `bun`; BusyBox `setpriv` can't switch users | 2026-12-12 |
| security scan | Trivy on the production image + `bun audit` (`bun run security:scan`), results in [SecurityScans.md](SecurityScans.md) | | | |
| dependency updates | Renovate (`renovate.json`), daily `audit.yml` workflow, notes at the end of the gate; what to do: [Updates.md](Updates.md) | | | |
| CI / registry | GitHub Actions → GHCR | Docker Hub | see [DECISIONS.md SEC-003](DECISIONS.md) | |
