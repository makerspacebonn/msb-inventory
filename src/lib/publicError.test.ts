import {
  isNotFound,
  isRedirect,
  notFound,
  redirect,
} from "@tanstack/react-router"
import { describe, expect, it } from "vitest"
import { AppError, errorMessage, errorReport } from "./errors"
import { newErrorId, toPublicError } from "./publicError"

// Shaped like what Drizzle throws for a failed query: the SQL, its
// parameters and the driver error ride along on the error object
function aDatabaseError(): Error {
  const error = new Error(
    'Failed query: select "id", "name" from "items" where "id" = $1\nparams: abc',
  )
  Object.assign(error, {
    query: 'select "id", "name" from "items" where "id" = $1',
    params: ["abc"],
    cause: new Error('invalid input syntax for type integer: "abc"'),
  })
  return error
}

describe("toPublicError", () => {
  it("passes errors thrown on purpose through unchanged", () => {
    const error = new AppError("FORBIDDEN", "Dafür brauchst du Admin-Rechte.")
    expect(toPublicError(error)).toBe(error)
  })

  it("passes redirects and not-found through, so routing still works", () => {
    const toLogin = redirect({ to: "/login" })
    const missing = notFound()
    expect(isRedirect(toPublicError(toLogin))).toBe(true)
    expect(isNotFound(toPublicError(missing))).toBe(true)
  })

  it.each([
    ["a database error", aDatabaseError()],
    ["a plain error", new Error("ENOENT: /app/public/container/img/x.jpg")],
    ["a thrown string", "something broke"],
    ["undefined", undefined],
  ])("replaces %s with a general error", (_label, error) => {
    const result = toPublicError(error)

    expect(result).toBeInstanceOf(AppError)
    expect(result).toMatchObject({ code: "INTERNAL", statusCode: 500 })
    // Nothing of the original survives, not even in extra properties
    const sent = JSON.stringify((result as AppError).toJSON())
    expect(sent).not.toMatch(/select|params|abc|ENOENT|\/app\/|broke/i)
    for (const key of ["query", "params", "cause"]) {
      expect(Object.hasOwn(result as object, key)).toBe(false)
    }
  })
})

describe("error ids", () => {
  it("gives every general error its own readable id", () => {
    const ids = new Set(Array.from({ length: 200 }, () => newErrorId()))
    expect(ids.size).toBe(200)
    for (const id of ids)
      expect(id).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/)
  })

  it("sends the id along with the general error", () => {
    const result = toPublicError(aDatabaseError(), "K7Q2-M9XD") as AppError
    expect(result.errorId).toBe("K7Q2-M9XD")
    expect(
      AppError.fromJSON(JSON.parse(JSON.stringify(result.toJSON()))),
    ).toMatchObject({
      code: "INTERNAL",
      errorId: "K7Q2-M9XD",
    })
  })
})

describe("what the user reads for a general error", () => {
  const error = () => toPublicError(aDatabaseError(), "K7Q2-M9XD")

  it("names the action, says it was recorded and gives the id", () => {
    expect(errorMessage(error(), "Speichern fehlgeschlagen")).toBe(
      "Speichern fehlgeschlagen. Der Fehler wurde unter der ID K7Q2-M9XD protokolliert. Bitte gib diese ID an einen Admin weiter.",
    )
  })

  it("doesn't double the full stop of the action's message", () => {
    expect(errorMessage(error(), "Die Suche ist fehlgeschlagen.")).toMatch(
      /^Die Suche ist fehlgeschlagen\. Der Fehler/,
    )
  })

  it("has no report for errors thrown on purpose", () => {
    const forbidden = new AppError(
      "FORBIDDEN",
      "Dafür brauchst du Admin-Rechte.",
    )
    expect(errorReport(forbidden)).toBeNull()
    expect(errorMessage(forbidden, "x")).toBe("Dafür brauchst du Admin-Rechte.")
  })
})
