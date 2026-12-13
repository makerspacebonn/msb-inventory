import { createServerFn } from "@tanstack/react-start"
import z from "zod/v4"
import { MAX_TOKEN_NAME_LENGTH } from "@/src/lib/accessTokenLimits"
import { hashAccessToken, newAccessToken } from "@/src/lib/accessTokens"
import { AppError, notFound } from "@/src/lib/errors"
import { idSchema, input } from "@/src/lib/input"
import { log } from "@/src/lib/log"
import { serverConfig } from "@/src/lib/serverConfig"
import { authGuardMiddleware } from "@/src/middleware/authMiddleware"
import { AccessTokenRepository } from "@/src/repositories/AccessTokenRepository"

// A member's tokens for AI assistants (AI-006)

/** More would be forgotten rather than used */
const MAX_TOKENS_PER_MEMBER = 10

/** The member's tokens, and where an assistant reaches the inventory */
export const fetchMyAccessTokens = createServerFn()
  .middleware([authGuardMiddleware])
  .handler(async ({ context }) => ({
    tokens: await new AccessTokenRepository().listFor(context.userId),
    mcpUrl: `${serverConfig().baseUrl}/api/mcp`,
  }))

/** A new token; the only time it is shown */
export const createAccessToken = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(
    input(
      z.object({
        name: z
          .string()
          .trim()
          .min(1, "Bitte einen Namen angeben")
          .max(MAX_TOKEN_NAME_LENGTH),
      }),
    ),
  )
  .handler(async ({ data: { name }, context }) => {
    const tokens = new AccessTokenRepository()
    if (
      (await tokens.listFor(context.userId)).length >= MAX_TOKENS_PER_MEMBER
    ) {
      throw new AppError(
        "INVALID_INPUT",
        `Höchstens ${MAX_TOKENS_PER_MEMBER} Zugänge; entzieh erst einen alten`,
      )
    }
    const token = newAccessToken()
    const created = await tokens.create(
      context.userId,
      name,
      hashAccessToken(token),
    )
    log.info("Access token created", {
      userId: context.userId,
      tokenId: created.id,
    })
    return { token, created }
  })

/** Takes a token back: the assistant using it is shut out at once */
export const revokeAccessToken = createServerFn({ method: "POST" })
  .middleware([authGuardMiddleware])
  .validator(input(z.object({ id: idSchema })))
  .handler(async ({ data: { id }, context }) => {
    if (!(await new AccessTokenRepository().revoke(id, context.userId))) {
      throw notFound("KI-Zugang")
    }
    log.info("Access token revoked", { userId: context.userId, tokenId: id })
  })
