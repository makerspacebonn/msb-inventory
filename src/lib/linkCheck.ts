import dns from "node:dns/promises"
import net from "node:net"

/**
 * AI-005: whether a link the AI suggested exists. The server fetches
 * addresses the AI made up, so it only contacts public web servers on the
 * usual ports, never the space's own network, and reads no content.
 *
 * - `ok`: the page answered
 * - `missing`: the page or the whole site doesn't exist
 * - `unknown`: it couldn't be checked (refused, too slow, not allowed)
 */
export type LinkStatus = "ok" | "missing" | "unknown"

export type LinkCheckDeps = {
  fetch: (url: string, init: RequestInit) => Promise<Response>
  /** All addresses of a host name; rejects with code ENOTFOUND if none */
  lookup: (host: string) => Promise<string[]>
  /** Host names on the internal network that may be checked anyway */
  allowedHosts: ReadonlySet<string>
  timeoutMs: number
}

const MAX_REDIRECTS = 5

// Not reachable from the internet: own network, loopback, link-local,
// carrier-grade NAT, documentation and reserved ranges
const NOT_PUBLIC = new net.BlockList()
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const) {
  NOT_PUBLIC.addSubnet(address, prefix, "ipv4")
}
// IPv6: only global unicast, without documentation and 6to4 (which can
// carry any IPv4 address)
const IPV6_GLOBAL = new net.BlockList()
IPV6_GLOBAL.addSubnet("2000::", 3, "ipv6")
for (const [address, prefix] of [
  ["2001:db8::", 32],
  ["2002::", 16],
] as const) {
  NOT_PUBLIC.addSubnet(address, prefix, "ipv6")
}

/** Whether an IP address belongs to the public internet */
export function isPublicAddress(address: string): boolean {
  const family = net.isIP(address)
  if (family === 4) return !NOT_PUBLIC.check(address, "ipv4")
  if (family === 6) {
    return (
      IPV6_GLOBAL.check(address, "ipv6") && !NOT_PUBLIC.check(address, "ipv6")
    )
  }
  return false
}

/** What a final answer (no redirect) says about the page */
export function statusFromResponse(status: number): LinkStatus {
  if (status >= 200 && status < 300) return "ok"
  if (status === 404 || status === 410) return "missing"
  // 401/403 and 429 often only mean "no robots"; 5xx may be temporary
  return "unknown"
}

const DEFAULT_PORTS: Record<string, string> = { "http:": "", "https:": "" }

/** Whether the host may be contacted; null when it doesn't exist */
async function mayContact(
  url: URL,
  deps: LinkCheckDeps,
): Promise<boolean | null> {
  if (deps.allowedHosts.has(url.host)) return true
  if (url.port !== DEFAULT_PORTS[url.protocol]) return false
  // IPv6 literals come in brackets
  const host = url.hostname.replace(/^\[(.*)\]$/, "$1")
  if (net.isIP(host)) return isPublicAddress(host)
  try {
    const addresses = await deps.lookup(host)
    return addresses.length > 0 && addresses.every(isPublicAddress)
  } catch (error) {
    if ((error as { code?: string }).code === "ENOTFOUND") return null
    throw error
  }
}

/** Asks for the page without its content; some servers only answer GET */
async function request(url: URL, deps: LinkCheckDeps, signal: AbortSignal) {
  const init = { redirect: "manual", signal } as const
  const head = await deps.fetch(url.href, { ...init, method: "HEAD" })
  if (head.status !== 403 && head.status !== 405 && head.status !== 501) {
    return head
  }
  const get = await deps.fetch(url.href, { ...init, method: "GET" })
  await get.body?.cancel()
  return get
}

/** Checks one link, following redirects; never throws */
export async function checkLink(
  link: string,
  deps: LinkCheckDeps,
): Promise<LinkStatus> {
  if (!URL.canParse(link)) return "missing"
  let url = new URL(link)
  if (!(url.protocol in DEFAULT_PORTS) || url.username || url.password) {
    return "missing"
  }

  const signal = AbortSignal.timeout(deps.timeoutMs)
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const allowed = await mayContact(url, deps)
      if (allowed === null) return "missing"
      if (!allowed) return "unknown"

      const response = await request(url, deps, signal)
      const location = response.headers.get("location")
      if (response.status >= 300 && response.status < 400 && location) {
        if (!URL.canParse(location, url)) return "unknown"
        url = new URL(location, url)
        if (!(url.protocol in DEFAULT_PORTS)) return "unknown"
        continue
      }
      return statusFromResponse(response.status)
    }
    return "unknown"
  } catch {
    // Too slow, refused, broken TLS: nothing certain about the page
    return "unknown"
  }
}

const HOST = /^[a-z0-9.-]+(:\d{1,5})?$/i

/**
 * Hosts in `LINK_CHECK_ALLOWED_HOSTS` (comma-separated, `name` or
 * `name:port`); null when the setting is malformed
 */
export function parseAllowedHosts(
  value: string | undefined,
): Set<string> | null {
  const hosts = (value ?? "")
    .split(",")
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean)
  return hosts.every((host) => HOST.test(host)) ? new Set(hosts) : null
}

/** The real network, for the server */
export const networkLinkCheck = (
  allowedHosts: ReadonlySet<string>,
): LinkCheckDeps => ({
  fetch: (url, init) =>
    fetch(url, {
      ...init,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; MSB-Inventar)" },
    }),
  lookup: async (host) =>
    (await dns.lookup(host, { all: true })).map(({ address }) => address),
  allowedHosts,
  timeoutMs: 5000,
})
