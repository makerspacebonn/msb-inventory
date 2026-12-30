import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import {
  GUIDE_IDS,
  GUIDES_SEEN_COOKIE,
  unseenGuides,
  withSeen,
} from "@/src/lib/guides"
import { input } from "@/src/lib/input"

/** The how-to videos the home page still offers on this device (UX-085) */
export const fetchUnseenGuides = createServerFn().handler(async () => {
  const { getCookie } = await import("@tanstack/react-start/server")
  return unseenGuides(getCookie(GUIDES_SEEN_COOKIE))
})

const YEAR_SECONDS = 365 * 24 * 60 * 60

/**
 * Takes guides off this device's home page, watched or hidden. For visitors
 * too: it only sets their own cookie
 */
export const markGuidesSeen = createServerFn({ method: "POST" })
  .validator(input(z.array(z.enum(GUIDE_IDS)).max(GUIDE_IDS.length)))
  .handler(async ({ data: ids }) => {
    const { getCookie, getRequestProtocol, setCookie } = await import(
      "@tanstack/react-start/server"
    )
    const seen = withSeen(getCookie(GUIDES_SEEN_COOKIE), ids)
    setCookie(GUIDES_SEEN_COOKIE, seen, {
      path: "/",
      maxAge: YEAR_SECONDS,
      sameSite: "lax",
      httpOnly: true,
      secure: getRequestProtocol() === "https",
    })
  })
