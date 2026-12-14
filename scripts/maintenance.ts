/**
 * Runs the one-off data tasks that haven't run yet (src/repositories/maintenance.ts).
 * Called by run.sh at every start, after the schema migrations (scripts/migrate.ts)
 */
import { log } from "../src/lib/log"
import { runMaintenance } from "../src/repositories/maintenance"

const ran = await runMaintenance()
log.info(
  ran.length > 0
    ? `Maintenance: ran ${ran.join(", ")}`
    : "Maintenance: nothing to do",
)
process.exit(0)
