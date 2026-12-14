import fs from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"

// SEC-004: the development database is only for the developer's own computer,
// and its password isn't in the (public) repository
const read = (file: string) =>
  fs.readFileSync(path.join(__dirname, "..", file), "utf8")

describe("development database", () => {
  it("is only published on the developer's own computer", () => {
    const published = [
      ...read("docker-compose.yml").matchAll(/^\s*- "?([^"\s]*:5432)"?\s*$/gm),
    ].map((match) => match[1])
    expect(published).toEqual(["127.0.0.1:5432:5432"])
  })

  it.each(["docker-compose.yml", ".env_example"])(
    "has no password in %s",
    (file) => {
      const passwords = [
        ...read(file).matchAll(/postgres:\/\/.+:([^:@]+)@/g),
        ...read(file).matchAll(
          /^\s*(?:- )?POSTGRES_PASSWORD[=:][ \t]*(\S.*)/gm,
        ),
      ].map((match) => defined(match[1], "password"))
      // Only references to the variable. Not even a comment in .env_example:
      // Docker would take it as the password
      expect(
        passwords.filter((p) => !/^\$\{POSTGRES_PASSWORD\b/.test(p)),
      ).toEqual([])
    },
  )
})
