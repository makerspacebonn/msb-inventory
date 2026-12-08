import { isCrawler, type Visitor, visitorAddress } from "./viewCounting"

/** Who sent the current request, for the statistics; null for crawlers */
export async function currentVisitor(
  userId: string | null,
): Promise<Visitor | null> {
  const { getRequest, getRequestIP } = await import(
    "@tanstack/react-start/server"
  )
  const { headers } = getRequest()
  const userAgent = headers.get("user-agent")
  if (isCrawler(userAgent)) return null
  return {
    userId,
    ip: visitorAddress(headers.get("x-forwarded-for")) ?? getRequestIP(),
    userAgent,
  }
}
