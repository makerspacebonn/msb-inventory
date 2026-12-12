/**
 * Which AI models describe photos, from the environment (docs/AI.md).
 * All providers are called through the OpenAI chat completions API, which
 * Gemini, OpenWebUI, Ollama and others offer too.
 */

export type AiModel = {
  /** As written in AI_MODELS, for logs: "openwebui/gemma4:26b" */
  label: string
  /** The provider's own name for it */
  model: string
  /** Where `/chat/completions` is added */
  baseUrl: string
  apiKey: string | null
}

export type AiConfig = {
  /** In the order they are tried; empty: the AI features are off */
  models: AiModel[]
  /** For all tried models together */
  timeoutMs: number
}

type Env = Record<string, string | undefined>

/** Providers whose address is known; they always need an API key */
const KNOWN_BASE_URLS: Record<string, string> = {
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  openai: "https://api.openai.com/v1",
}

const DEFAULT_GEMINI_MODEL = "gemini-3.8-flash"

// nginx, the production proxy, stops waiting for an answer after 60 seconds
const DEFAULT_TIMEOUT_SECONDS = 55

const isHttpUrl = (value: string) =>
  URL.canParse(value) && /^https?:$/.test(new URL(value).protocol)

/** Reads the configuration; throws one error that lists every problem */
export function parseAiConfig(env: Env): AiConfig {
  const { config, problems } = readAiConfig(env)
  if (problems.length > 0) {
    throw new Error(
      `AI configuration:\n${problems.map((p) => `- ${p}`).join("\n")}`,
    )
  }
  return config
}

/** What is wrong with the AI settings, for the check at startup (SEC-007) */
export function aiConfigProblems(env: Env): string[] {
  return readAiConfig(env).problems
}

function readAiConfig(env: Env): { config: AiConfig; problems: string[] } {
  const problems: string[] = []
  const read = (name: string) => env[name]?.trim() || null

  // Before AI_MODELS existed, a Gemini key was the whole configuration
  const entries =
    read("AI_MODELS") ??
    (read("GEMINI_API_KEY")
      ? `gemini/${read("GEMINI_MODEL") ?? DEFAULT_GEMINI_MODEL}`
      : "")

  const models: AiModel[] = []
  for (const label of entries
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)) {
    // Only the first slash separates: model names may contain more
    const [, provider, model] = label.match(/^([a-z][a-z0-9_]*)\/(.+)$/) ?? []
    if (!provider || !model) {
      problems.push(`AI_MODELS: "${label}" is not in the form provider/model`)
      continue
    }
    const prefix = provider.toUpperCase()
    const known = KNOWN_BASE_URLS[provider]
    const baseUrl = read(`${prefix}_BASE_URL`) ?? known
    const apiKey = read(`${prefix}_API_KEY`)
    if (!baseUrl) {
      problems.push(`${prefix}_BASE_URL is missing, needed for "${label}"`)
    } else if (!isHttpUrl(baseUrl)) {
      problems.push(`${prefix}_BASE_URL is not an http(s) address`)
    }
    if (known && !apiKey) {
      problems.push(`${prefix}_API_KEY is missing, needed for "${label}"`)
    }
    models.push({
      label,
      model,
      baseUrl: (baseUrl ?? "").replace(/\/+$/, ""),
      apiKey,
    })
  }

  const seconds = Number(read("AI_TIMEOUT_SECONDS") ?? DEFAULT_TIMEOUT_SECONDS)
  if (!(seconds > 0 && seconds <= 240)) {
    problems.push("AI_TIMEOUT_SECONDS must be a number from 1 to 240")
  }

  return {
    config: { models, timeoutMs: seconds * 1000 },
    problems: [...new Set(problems)],
  }
}

let config: AiConfig | undefined

/** The configuration of this server, read once (`src/server.ts`, at startup) */
export function getAiConfig(): AiConfig {
  config ??= parseAiConfig(process.env)
  return config
}
