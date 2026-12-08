import { drizzle } from "drizzle-orm/node-postgres"
import * as schema from "../../src/drizzle/schema"

/** The app's database, for what the app itself can't set up or show */
export function openDatabase() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("DATABASE_URL is missing")
  return drizzle(url, { schema })
}
