import z from "zod/v4"
import type { AiConfig, AiModel } from "./aiConfig"
import { AppError, aiNotConfigured } from "./errors"
import { log } from "./log"

/** Time kept for each later model, when an earlier one is slow */
const RESERVED_MS = 20_000

const completionSchema = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
})

/** Why a model gave no usable answer: `cause` for the log, the rest for users */
class ModelFailure extends Error {
  constructor(
    readonly userError: AppError,
    details: string,
  ) {
    super(details)
  }
}

/**
 * Shows the images to the configured models, in their order, until one gives
 * an answer that fits the schema. A model that fails in any way (offline, too
 * slow, rate limit, unusable answer) is logged and the next one is asked; if
 * none is left, the last one's error is thrown.
 */
export async function askAboutImages<T>({
  config,
  prompt,
  images,
  answer,
  fetch: send = fetch,
  now = Date.now,
}: {
  config: AiConfig
  prompt: string
  /** As data URLs */
  images: string[]
  answer: z.ZodType<T>
  fetch?: (url: string, init: RequestInit) => Promise<Response>
  now?: () => number
}): Promise<T> {
  let lastError = aiNotConfigured()
  const end = now() + config.timeoutMs

  for (const [index, model] of config.models.entries()) {
    const left = config.models.length - index
    const remaining = Math.max(1, end - now())
    const timeoutMs = Math.max(
      remaining / left,
      remaining - RESERVED_MS * (left - 1),
    )
    try {
      return await askModel(model, { prompt, images, answer, send, timeoutMs })
    } catch (error) {
      if (!(error instanceof ModelFailure)) throw error
      log.warn("AI model failed", {
        model: model.label,
        reason: error.message,
      })
      lastError = error.userError
    }
  }
  throw lastError
}

async function askModel<T>(
  model: AiModel,
  {
    prompt,
    images,
    answer,
    send,
    timeoutMs,
  }: {
    prompt: string
    images: string[]
    answer: z.ZodType<T>
    send: (url: string, init: RequestInit) => Promise<Response>
    timeoutMs: number
  },
): Promise<T> {
  const request = buildRequest(model, { prompt, images, answer })
  const { status, text } = await sendRequest(request, send, timeoutMs)
  if (status < 200 || status >= 300) {
    throw new ModelFailure(
      rejectionError(status, text, model.label),
      rejectionDetails(status, text),
    )
  }
  return parseAnswer(text, answer)
}

/** A chat completion request, without its timeout */
export type ModelRequest = {
  url: string
  headers: Record<string, string>
  body: string
}

/** The chat completion request asking the model for an answer in the schema */
export function buildRequest(
  model: AiModel,
  {
    prompt,
    images,
    answer,
  }: { prompt: string; images: string[]; answer: z.ZodType },
): ModelRequest {
  return {
    url: `${model.baseUrl}/chat/completions`,
    headers: {
      "Content-Type": "application/json",
      ...(model.apiKey ? { Authorization: `Bearer ${model.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: model.model,
      stream: false,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            ...images.map((url) => ({
              type: "image_url",
              image_url: { url },
            })),
          ],
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "answer",
          strict: true,
          schema: z.toJSONSchema(answer),
        },
      },
    }),
  }
}

/** Sends the request; a model that can't be reached or is too slow fails */
async function sendRequest(
  { url, headers, body }: ModelRequest,
  send: (url: string, init: RequestInit) => Promise<Response>,
  timeoutMs: number,
): Promise<{ status: number; text: string }> {
  try {
    const response = await send(url, {
      method: "POST",
      headers,
      body,
      signal: AbortSignal.timeout(Math.ceil(timeoutMs)),
    })
    return { status: response.status, text: await response.text() }
  } catch (error) {
    throw new ModelFailure(
      new AppError(
        "AI_UNAVAILABLE",
        "Die KI ist gerade nicht erreichbar. Bitte versuche es später erneut.",
      ),
      unreachableDetails(error, timeoutMs),
    )
  }
}

/** For the log: why the request got no response */
export function unreachableDetails(error: unknown, timeoutMs: number): string {
  return error instanceof Error && error.name === "TimeoutError"
    ? `no answer within ${Math.round(timeoutMs / 1000)} s`
    : `not reachable (${error instanceof Error ? error.message : error})`
}

/** For the log: the status and the start of the body, on one line */
export function rejectionDetails(status: number, body: string): string {
  return `HTTP ${status} ${body.replace(/\s+/g, " ").slice(0, 300)}`
}

/** The model's answer from a chat completion, if it fits the schema */
function parseAnswer<T>(text: string, answer: z.ZodType<T>): T {
  const completion = completionSchema.safeParse(parseJson(text))
  // The schema asks for at least one choice
  const [choice] = completion.success ? completion.data.choices : []
  if (!choice) throw unusable("not a chat completion")
  const result = answer.safeParse(parseJson(choice.message.content))
  if (!result.success) {
    // Where it's wrong, not the answer itself
    const fields = result.error.issues.map((i) => i.path.join(".") || "answer")
    throw unusable(`answer doesn't fit the schema: ${fields.join(", ")}`)
  }
  return result.data
}

function unusable(details: string): ModelFailure {
  return new ModelFailure(
    new AppError(
      "AI_FAILED",
      "Die KI-Analyse ist fehlgeschlagen. Bitte versuche es erneut.",
    ),
    details,
  )
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** What a rejected request means for the user */
export function rejectionError(
  status: number,
  body: string,
  label: string,
): AppError {
  if (status === 429) {
    if (/per ?day/i.test(body)) {
      return new AppError(
        "AI_RATE_LIMITED",
        "Das Tageslimit der KI ist erreicht. Bitte versuche es morgen erneut.",
      )
    }
    const seconds = body.match(/retry in (\d+(?:\.\d+)?)\s*s/i)?.[1]
    return new AppError(
      "AI_RATE_LIMITED",
      seconds
        ? `Das Limit der KI ist erreicht. Versuche es in ${Math.ceil(Number(seconds))} Sekunden erneut.`
        : "Das Limit der KI ist erreicht. Bitte warte einen Moment und versuche es erneut.",
    )
  }
  if (status === 402) {
    return new AppError(
      "AI_UNAVAILABLE",
      "Das KI-Guthaben ist aufgebraucht. Bitte gib einem Admin Bescheid.",
    )
  }
  if (status === 401 || status === 403 || /api key/i.test(body)) {
    return new AppError(
      "NOT_CONFIGURED",
      `Der Zugang zum KI-Modell "${label}" wurde abgelehnt. Bitte gib einem Admin Bescheid.`,
    )
  }
  // OpenWebUI answers 400 for an unknown model
  if (status === 404 || /model.{0,40}not found/i.test(body)) {
    return new AppError(
      "NOT_CONFIGURED",
      `Das KI-Modell "${label}" gibt es nicht. Bitte gib einem Admin Bescheid.`,
    )
  }
  if (status === 413) {
    return new AppError(
      "TOO_LARGE",
      "Die Bilder sind zu groß für die KI. Nimm weniger oder kleinere Bilder.",
    )
  }
  if (status >= 500) {
    return new AppError(
      "AI_UNAVAILABLE",
      "Die KI ist vorübergehend nicht verfügbar. Bitte versuche es später erneut.",
    )
  }
  return new AppError(
    "AI_FAILED",
    "Die KI konnte das Bild nicht verarbeiten. Versuche es mit einem anderen Bild.",
  )
}
