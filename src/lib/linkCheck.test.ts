import { describe, expect, it } from "vitest"
import { defined } from "@/src/test/defined"
import {
  checkLink,
  isPublicAddress,
  type LinkCheckDeps,
  statusFromResponse,
} from "./linkCheck"

describe("isPublicAddress", () => {
  it.each([
    "8.8.8.8",
    "150.171.109.35",
    "2603:1061:14:22::1",
    "2a00:1450:4001::200e",
  ])("%s is public", (address) => {
    expect(isPublicAddress(address)).toBe(true)
  })

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.20.0.5",
    "192.168.178.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "255.255.255.255",
    "224.0.0.1",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "2001:db8::1",
    "2002:7f00:1::",
    "localhost",
    "",
  ])("%s is not public", (address) => {
    expect(isPublicAddress(address)).toBe(false)
  })
})

describe("statusFromResponse", () => {
  it.each([
    [200, "ok"],
    [204, "ok"],
    [404, "missing"],
    [410, "missing"],
    [401, "unknown"],
    [403, "unknown"],
    [429, "unknown"],
    [500, "unknown"],
    [503, "unknown"],
  ] as const)("%i → %s", (status, result) => {
    expect(statusFromResponse(status)).toBe(result)
  })
})

type Answer = { status: number; location?: string }

/** A network where each URL answers as given; records what was asked */
function network(
  answers: Record<string, Answer | Answer[]>,
  overrides: Partial<LinkCheckDeps> = {},
) {
  const requests: string[] = []
  const deps: LinkCheckDeps = {
    fetch: async (url, init) => {
      requests.push(`${init.method} ${url}`)
      const entry = answers[url]
      if (!entry) throw new TypeError("fetch failed")
      const answer = Array.isArray(entry)
        ? defined(entry[init.method === "HEAD" ? 0 : 1] ?? entry[0], "answer")
        : entry
      return new Response(null, {
        status: answer.status,
        headers: answer.location ? { location: answer.location } : {},
      })
    },
    lookup: async () => ["93.184.215.14"],
    allowedHosts: new Set(),
    timeoutMs: 1000,
    ...overrides,
  }
  return { deps, requests }
}

describe("checkLink", () => {
  it("finds an existing page with HEAD only", async () => {
    const { deps, requests } = network({
      "https://example.org/manual.pdf": { status: 200 },
    })
    expect(await checkLink("https://example.org/manual.pdf", deps)).toBe("ok")
    expect(requests).toEqual(["HEAD https://example.org/manual.pdf"])
  })

  it("reports a page that doesn't exist", async () => {
    const { deps } = network({ "https://example.org/x": { status: 404 } })
    expect(await checkLink("https://example.org/x", deps)).toBe("missing")
  })

  it("reports a site that doesn't exist, without contacting it", async () => {
    const { deps, requests } = network(
      {},
      {
        lookup: () =>
          Promise.reject(Object.assign(new Error("x"), { code: "ENOTFOUND" })),
      },
    )
    expect(await checkLink("https://nope.example/manual", deps)).toBe("missing")
    expect(requests).toEqual([])
  })

  it("follows redirects to the final page", async () => {
    const { deps } = network({
      "http://example.org/a": {
        status: 301,
        location: "https://example.org/a",
      },
      "https://example.org/a": { status: 302, location: "/de/a" },
      "https://example.org/de/a": { status: 404 },
    })
    expect(await checkLink("http://example.org/a", deps)).toBe("missing")
  })

  it("gives up after too many redirects", async () => {
    const { deps } = network({
      "https://example.org/loop": {
        status: 302,
        location: "https://example.org/loop",
      },
    })
    expect(await checkLink("https://example.org/loop", deps)).toBe("unknown")
  })

  it("asks with GET when a server refuses HEAD", async () => {
    const { deps, requests } = network({
      "https://example.org/m": [{ status: 405 }, { status: 200 }],
    })
    expect(await checkLink("https://example.org/m", deps)).toBe("ok")
    expect(requests).toEqual([
      "HEAD https://example.org/m",
      "GET https://example.org/m",
    ])
  })

  it.each([
    ["the own network by name", "https://printer.local/", ["192.168.1.20"]],
    [
      "one internal address among public ones",
      "https://mixed.example/",
      ["93.184.215.14", "10.0.0.1"],
    ],
    ["an IP address", "http://127.0.0.1/admin", []],
    ["an IPv6 address", "http://[::1]/", []],
    ["another port", "https://example.org:8443/", ["93.184.215.14"]],
  ])("doesn't contact %s", async (_, link, addresses) => {
    const { deps, requests } = network(
      { [link]: { status: 200 } },
      { lookup: async () => addresses },
    )
    expect(await checkLink(link, deps)).toBe("unknown")
    expect(requests).toEqual([])
  })

  it("doesn't follow a redirect into the own network", async () => {
    const { deps, requests } = network({
      "https://example.org/r": {
        status: 302,
        location: "http://169.254.169.254/latest",
      },
    })
    expect(await checkLink("https://example.org/r", deps)).toBe("unknown")
    expect(requests).toEqual(["HEAD https://example.org/r"])
  })

  it("contacts allowed internal hosts", async () => {
    const { deps } = network(
      { "http://wiki:8080/page": { status: 200 } },
      {
        lookup: async () => ["172.18.0.3"],
        allowedHosts: new Set(["wiki:8080"]),
      },
    )
    expect(await checkLink("http://wiki:8080/page", deps)).toBe("ok")
  })

  it.each([
    "not a link",
    "ftp://example.org/manual.pdf",
    "javascript:alert(1)",
    "https://user:secret@example.org/",
  ])("rejects %s without contacting anything", async (link) => {
    const { deps, requests } = network({})
    expect(await checkLink(link, deps)).toBe("missing")
    expect(requests).toEqual([])
  })

  it("can't say anything when the server doesn't answer", async () => {
    const { deps } = network({})
    expect(await checkLink("https://example.org/down", deps)).toBe("unknown")
  })

  it("stops waiting after the time limit", async () => {
    const { deps } = network(
      {},
      {
        timeoutMs: 20,
        fetch: (_, init) =>
          new Promise((_, reject) =>
            init.signal?.addEventListener("abort", () =>
              reject(init.signal?.reason),
            ),
          ),
      },
    )
    expect(await checkLink("https://example.org/slow", deps)).toBe("unknown")
  })
})
