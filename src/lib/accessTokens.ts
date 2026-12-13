import { createHash, randomBytes } from "node:crypto"

// Personal access tokens for AI assistants (AI-006)

/** Recognizable in configs and secret scanners */
const PREFIX = "msb_"

/** A new token: 32 random bytes, shown to the member once */
export const newAccessToken = (): string =>
  `${PREFIX}${randomBytes(32).toString("base64url")}`

/**
 * What is stored and looked up: the token's SHA-256. The token is random
 * and long, so no salt or slow hash is needed, and a lookup by hash doesn't
 * compare the secret itself
 */
export const hashAccessToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex")

/** The token of an `Authorization: Bearer …` header, if it has one */
export function bearerToken(header: string | null): string | null {
  const match = header?.match(/^Bearer\s+(\S+)\s*$/i)
  const token = match?.[1]
  return token?.startsWith(PREFIX) ? token : null
}
