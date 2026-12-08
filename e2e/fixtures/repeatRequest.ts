import type { Page, Request } from "@playwright/test"

/** Sends a request of the page again, like a script would; returns the statuses */
export async function repeatRequest(
  page: Page,
  request: Request,
  times: number,
): Promise<number[]> {
  const headers = await request.allHeaders()
  // Set by the browser itself
  for (const name of Object.keys(headers)) {
    if (/^(:|host$|connection$|content-length$|cookie$)/.test(name)) {
      delete headers[name]
    }
  }
  const statuses: number[] = []
  while (statuses.length < times) {
    const batch = Math.min(10, times - statuses.length)
    const responses = await Promise.all(
      Array.from({ length: batch }, () =>
        page.request.fetch(request.url(), {
          method: request.method(),
          headers,
          data: request.postDataBuffer() ?? undefined,
        }),
      ),
    )
    statuses.push(...responses.map((response) => response.status()))
  }
  return statuses
}
