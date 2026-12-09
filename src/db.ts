import { drizzle, type NodePgQueryResultHKT } from "drizzle-orm/node-postgres"
import type { PgDatabase } from "drizzle-orm/pg-core"
import * as schema from "./drizzle/schema"
import { log } from "./lib/log"

export const db = drizzle(process.env.DATABASE_URL as string, {
  schema,
  // Without the values, e.g. names, email addresses and session tokens
  // (PRIV-001)
  logger: { logQuery: (sql) => log.debug("Query", { sql }) },
})

/** The database or an open transaction: repositories work with either */
export type Database = PgDatabase<NodePgQueryResultHKT, typeof schema>
