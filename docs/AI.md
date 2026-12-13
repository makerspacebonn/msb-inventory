# AI setup

The AI describes an item from its photos and powers the search by photo. Without a configured model, both are hidden and the rest of the app works as usual.

## Choosing the models

`AI_MODELS` in `.env` lists the models as `provider/model`, separated by commas. They are tried in this order: when one is offline, too slow, over its limit or gives an unusable answer, the next one is asked. The server log says which model failed and why (`AI model … failed: …`).

```bash
# Own server first, Gemini when it doesn't answer
AI_MODELS=openwebui/gemma4:26b,gemini/gemini-3.8-flash
OPENWEBUI_BASE_URL=http://ai.example:3000/api
OPENWEBUI_API_KEY=
GEMINI_API_KEY=
```

A mistake in these settings stops the app at startup with a list of all problems. With only `GEMINI_API_KEY` set (and optionally `GEMINI_MODEL`), Gemini is used, as before `AI_MODELS` existed.

## Providers

Every provider is called through the OpenAI chat completions API. The provider's name decides which settings belong to it: `NAME_BASE_URL` and `NAME_API_KEY`.

| Provider | Settings | Model name | Tested |
|---|---|---|---|
| Google Gemini | `GEMINI_API_KEY` | `gemini/gemini-3.8-flash` | 2026-12-08 |
| OpenWebUI | `OPENWEBUI_BASE_URL=http://<host>:3000/api`, `OPENWEBUI_API_KEY` (in OpenWebUI: Settings → Account) | `openwebui/gemma4:26b` | 2026-12-08 |
| OpenAI | `OPENAI_API_KEY` | `openai/<model>` | no |
| Ollama without OpenWebUI | `OLLAMA_BASE_URL=http://<host>:11434/v1`, no key | `ollama/<model>` | no |
| any other with this API | `NAME_BASE_URL`, `NAME_API_KEY` if it needs one; the name is free (lowercase letters, digits, `_`) | `name/<model>` | no |

The model must be able to read **images** and to answer in a given **JSON schema** (`response_format: json_schema`). The app's server must be able to reach the address: one in a home or office network doesn't work from a server on the internet.

Before using a new provider in production, update [Datenschutz.md](Datenschutz.md): it names who receives the photos.

## Limit per person

Each person can use the AI 60 times per hour and 200 times per day, item descriptions and photo searches together (`AI_LIMITS` in `src/lib/usageLimits.ts`). Over the limit, a message says when it works again. The count is kept in memory, so a restart resets it. For a limit on the total costs, set a budget at the provider.

## Time limit

All models together get `AI_TIMEOUT_SECONDS` (55 if not set), because nginx stops waiting after 60 seconds by default; to allow more, raise its `proxy_read_timeout` too. A slow model is stopped early enough to leave 20 seconds for each one after it (with three or more models, at least an equal share of the time).

A local model that isn't in memory has to load first. If that takes longer than its time, the next model answers; keeping the model loaded on the AI server avoids it.

## Measured on 2026-12-08

Eight item photos with the real categories and tags:

| Model | Time per photo | Category as in the inventory |
|---|---|---|
| `gemini/gemini-3.8-flash` | 6–12 s | 8 of 8 |
| `openwebui/gemma4:26b` | 11–22 s, 38 s when it had to load | 7 of 8 |

On a single photo, `qwen3.8:27b` read the labels correctly but chose a wrong category, and `gemma4:e4b` was right but took 35 s.

## AI assistants: KI-Zugang (AI-006)

An AI assistant such as Claude Code can search, create and change items and locations, as the member who allowed it. It can't delete anything. Its changes go through the app's own saving (`src/lib/itemWrites.ts`, `src/lib/locationWrites.ts`), so they show in the changelog under that member and can be undone there.

- Endpoint: `POST /api/mcp` (MCP, Streamable HTTP, stateless, JSON answers), tools in `src/mcp/inventoryServer.ts`: search and read items and locations, list tags with their counts, create and change items and locations, read the synonyms of the search and (admins only, checked as in the app) change them (UX-062)
- Login: a personal token from the page "KI-Zugang" (`/ai-access`, in the menu), sent as `Authorization: Bearer msb_…`. Only its SHA-256 is stored; it is shown once. Members see and revoke their own tokens there; a banned member's tokens stop working. Deleting a person deletes their tokens
- Setup in Claude Code, as the page shows it, the same on Linux, macOS and Windows: the token goes with an editor into the `env` section of Claude Code's `~/.claude/settings.json` as `MSB_INVENTORY_TOKEN`; the server is registered with `--header 'Authorization: Bearer ${MSB_INVENTORY_TOKEN}'` (double quotes in cmd), which Claude Code fills in from that `env` when it connects (checked with Claude Code on 2026-12-13). The token is in no command, so no shell history keeps it. A new token only needs the settings changed
- Tokens aren't in backups

