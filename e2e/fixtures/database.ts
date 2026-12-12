import { drizzle } from "drizzle-orm/node-postgres"
import * as schema from "../../src/drizzle/schema"

let database: ReturnType<typeof connect> | undefined

function connect(connectionString: string) {
  // The worker may exit once nothing uses the pool; tests never close it
  return drizzle({
    connection: { connectionString, allowExitOnIdle: true },
    schema,
  })
}

/**
 * The app's database, for what the app itself can't set up or show. One
 * pool per worker: with fullyParallel a worker can run a file's afterAll
 * and later get another test of the same file, so no spec may end it
 */
export function openDatabase() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("DATABASE_URL is missing")
  database ??= connect(url)
  return database
}
