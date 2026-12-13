import { createFileRoute } from "@tanstack/react-router"

// The inventory's MCP server for AI assistants such as Claude Code (AI-006).
// Stateless: every request carries the member's token and gets its own
// server. Server-only modules are loaded in the handler

const refuse = (status: number, message: string, headers = {}) =>
  Response.json(
    { jsonrpc: "2.0", error: { code: -32001, message }, id: null },
    { status, headers },
  )

async function handle(request: Request): Promise<Response> {
  const { bearerToken, hashAccessToken } = await import(
    "@/src/lib/accessTokens"
  )
  const token = bearerToken(request.headers.get("authorization"))
  const { AccessTokenRepository } = await import(
    "@/src/repositories/AccessTokenRepository"
  )
  const owner = token
    ? await new AccessTokenRepository().ownerOfToken(hashAccessToken(token))
    : null
  if (!owner) {
    return refuse(401, "Ein gültiger KI-Zugang fehlt (Bearer-Token)", {
      "WWW-Authenticate": 'Bearer realm="msb-inventory"',
    })
  }

  const { inventoryServer } = await import("@/src/mcp/inventoryServer")
  const { WebStandardStreamableHTTPServerTransport } = await import(
    "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js"
  )
  const server = inventoryServer(owner.userId, __APP_VERSION__)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  try {
    return await transport.handleRequest(request)
  } finally {
    await server.close()
  }
}

export const Route = createFileRoute("/api/mcp")({
  server: {
    handlers: {
      POST: ({ request }) => handle(request),
      // Without sessions there is no stream to open or end
      GET: () => refuse(405, "Nur POST", { Allow: "POST" }),
      DELETE: () => refuse(405, "Nur POST", { Allow: "POST" }),
    },
  },
})
