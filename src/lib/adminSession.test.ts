import { describe, expect, it, vi } from "vitest"
import { ADMIN_CONFIRM_MINUTES } from "./adminConfirm"
import { type AdminState, createAdminConfirmer } from "./adminSession"

const NOW = new Date("2026-12-09T12:00:00.000Z")
const GROUP = "zeug-admin@idm"
const seconds = (date: Date) => Math.floor(date.getTime() / 1000)
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60 * 1000)

const anIdToken = (issuedAt: Date, groups: string[]) =>
  [
    "e30",
    Buffer.from(JSON.stringify({ iat: seconds(issuedAt), groups })).toString(
      "base64url",
    ),
    "sig",
  ].join(".")

const anAdmin = { id: "u1", role: "admin" }

function aConfirmer(
  state: AdminState | null,
  overrides: Partial<Parameters<typeof createAdminConfirmer>[0]> = {},
) {
  // "lapsed": a member until the next login, Kanidm didn't answer
  const roles: Record<string, string> = {}
  const deps = {
    kanidmInUse: true,
    devLogin: false,
    adminGroup: GROUP,
    now: () => NOW,
    load: vi.fn(async () => state),
    refresh: vi.fn(async () => anIdToken(NOW, [GROUP])),
    setRole: vi.fn(
      async (userId: string, role: "admin" | "user", lapsed: boolean) => {
        roles[userId] = lapsed ? "lapsed" : role
      },
    ),
    warn: vi.fn(),
    ...overrides,
  }
  return { isConfirmedAdmin: createAdminConfirmer(deps), deps, roles }
}

const aKanidmAccount = (minutes: number, accountId = "a1") => ({
  accountId,
  idToken: anIdToken(minutesAgo(minutes), [GROUP]),
  updatedAt: minutesAgo(minutes),
})

const confirmedMinutesAgo = (minutes: number) => ({
  role: "admin",
  kanidmAccounts: [aKanidmAccount(minutes)],
})

describe("isConfirmedAdmin", () => {
  it("doesn't bother Kanidm about members who aren't admins", async () => {
    const { isConfirmedAdmin, deps } = aConfirmer(confirmedMinutesAgo(60))
    expect(await isConfirmedAdmin({ id: "u1", role: "user" })).toBe(false)
    expect(await isConfirmedAdmin(null)).toBe(false)
    expect(deps.load).not.toHaveBeenCalled()
  })

  it("lets an admin Kanidm confirmed recently through without asking", async () => {
    const { isConfirmedAdmin, deps } = aConfirmer(confirmedMinutesAgo(1))
    expect(await isConfirmedAdmin(anAdmin)).toBe(true)
    expect(deps.refresh).not.toHaveBeenCalled()
  })

  it("follows the stored role, not the session's copy of it", async () => {
    const { isConfirmedAdmin } = aConfirmer({
      ...confirmedMinutesAgo(1),
      role: "user",
    })
    expect(await isConfirmedAdmin(anAdmin)).toBe(false)
  })

  it("keeps an admin Kanidm still names after asking again", async () => {
    const { isConfirmedAdmin, deps, roles } = aConfirmer(
      confirmedMinutesAgo(ADMIN_CONFIRM_MINUTES + 1),
    )
    expect(await isConfirmedAdmin(anAdmin)).toBe(true)
    expect(deps.refresh).toHaveBeenCalledWith("u1", "a1")
    expect(roles.u1).toBe("admin")
  })

  it("ends admin rights for someone no longer in the admin group", async () => {
    const { isConfirmedAdmin, roles } = aConfirmer(
      confirmedMinutesAgo(ADMIN_CONFIRM_MINUTES + 1),
      { refresh: vi.fn(async () => anIdToken(NOW, ["makers"])) },
    )
    expect(await isConfirmedAdmin(anAdmin)).toBe(false)
    expect(roles.u1).toBe("user")
  })

  it.each([
    ["Kanidm refuses", () => Promise.reject(new Error("invalid_grant"))],
    ["Kanidm returns no token", () => Promise.resolve(null)],
    [
      "Kanidm returns the old token",
      () => Promise.resolve(anIdToken(minutesAgo(30), [GROUP])),
    ],
  ])("pauses admin rights until the next login when %s", async (_, refresh) => {
    const { isConfirmedAdmin, roles, deps } = aConfirmer(
      confirmedMinutesAgo(ADMIN_CONFIRM_MINUTES + 1),
      { refresh: vi.fn(refresh) },
    )
    expect(await isConfirmedAdmin(anAdmin)).toBe(false)
    expect(roles.u1).toBe("lapsed")
    expect(deps.warn).toHaveBeenCalledOnce()
  })

  it("pauses admin rights when Kanidm doesn't answer in time", async () => {
    vi.useFakeTimers()
    try {
      const { isConfirmedAdmin, roles } = aConfirmer(
        confirmedMinutesAgo(ADMIN_CONFIRM_MINUTES + 1),
        { refresh: vi.fn(() => new Promise<string>(() => {})) },
      )
      const answer = isConfirmedAdmin(anAdmin)
      await vi.advanceTimersByTimeAsync(10_000)
      expect(await answer).toBe(false)
      expect(roles.u1).toBe("lapsed")
    } finally {
      vi.useRealTimers()
    }
  })

  it("asks Kanidm only once when several requests arrive together", async () => {
    let answer: (token: string) => void = () => {}
    const refresh = vi.fn(
      () => new Promise<string>((resolve) => (answer = resolve)),
    )
    const { isConfirmedAdmin } = aConfirmer(
      confirmedMinutesAgo(ADMIN_CONFIRM_MINUTES + 1),
      { refresh },
    )
    const answers = [isConfirmedAdmin(anAdmin), isConfirmedAdmin(anAdmin)]
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
    answer(anIdToken(NOW, [GROUP]))
    expect(await Promise.all(answers)).toEqual([true, true])
    expect(refresh).toHaveBeenCalledOnce()
  })

  it("asks Kanidm when its stored token can't be read", async () => {
    const { isConfirmedAdmin, deps } = aConfirmer({
      role: "admin",
      kanidmAccounts: [{ accountId: "a1", idToken: null, updatedAt: NOW }],
    })
    expect(await isConfirmedAdmin(anAdmin)).toBe(true)
    expect(deps.refresh).toHaveBeenCalledOnce()
  })

  // Kanidm once changed the ids it gives members, so some have an old,
  // unused account next to the one they log in with
  it("goes by the Kanidm account used last", async () => {
    const recent = aConfirmer({
      role: "admin",
      kanidmAccounts: [aKanidmAccount(60 * 24 * 150, "old"), aKanidmAccount(1)],
    })
    expect(await recent.isConfirmedAdmin(anAdmin)).toBe(true)
    expect(recent.deps.refresh).not.toHaveBeenCalled()

    const due = aConfirmer({
      role: "admin",
      kanidmAccounts: [
        aKanidmAccount(60 * 24 * 150, "old"),
        aKanidmAccount(ADMIN_CONFIRM_MINUTES + 1, "current"),
      ],
    })
    expect(await due.isConfirmedAdmin(anAdmin)).toBe(true)
    expect(due.deps.refresh).toHaveBeenCalledWith("u1", "current")
  })

  it("refuses an admin without a Kanidm account", async () => {
    const { isConfirmedAdmin } = aConfirmer({
      role: "admin",
      kanidmAccounts: [],
    })
    expect(await isConfirmedAdmin(anAdmin)).toBe(false)
  })

  it("keeps the dev login's admin", async () => {
    const { isConfirmedAdmin } = aConfirmer(
      { role: "admin", kanidmAccounts: [] },
      { devLogin: true },
    )
    expect(await isConfirmedAdmin(anAdmin)).toBe(true)
  })
})
