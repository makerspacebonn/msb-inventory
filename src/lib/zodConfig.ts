import { z } from "zod"

// Zod probes for new Function() to compile its schemas. The content policy
// forbids that (no 'unsafe-eval'), so validate without compiling. Imported
// first in src/router.tsx: the probe runs when a schema is created, i.e.
// while the route modules load
z.config({ jitless: true })

// German messages for invalid input, as the app speaks German (SEC-006)
z.config(z.locales.de())
