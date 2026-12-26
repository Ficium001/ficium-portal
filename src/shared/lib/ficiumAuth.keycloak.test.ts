import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// The runtime config is read when the module loads.
async function load() {
  vi.resetModules()
  window.__FICIUM_CONFIG__ = { apiUrl: "https://api.test" }
  return import("./ficiumAuth")
}

function jwt(claims: Record<string, unknown>): string {
  return `e30.${btoa(JSON.stringify(claims))}.sig`
}

const SESSION = {
  sub: "u1", idp: "keycloak", email: "a@bank.test", user_role: "institution_admin",
  institution_id: "inst-1", member_id: "m1", module_permissions: ["inst:deals"], display_name: "A Banker",
}

let calls: { url: string; init?: RequestInit }[]
let replies: Record<string, () => Response>

beforeEach(() => {
  sessionStorage.clear()
  calls = []
  replies = {}
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({ url, init })
    const r = replies[url]
    return r ? r() : new Response("{}", { status: 404 })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete window.__FICIUM_CONFIG__
})

describe("ficiumAuth in Keycloak mode", () => {
  it("with nothing in the tab, asks the Worker for a token, then loads the session context", async () => {
    replies["/auth/refresh"] = () => new Response(JSON.stringify({ access_token: jwt({ sub: "u1" }), expires_in: 300 }))
    replies["https://api.test/session"] = () => new Response(JSON.stringify(SESSION))
    const auth = await load()

    const token = await auth.getValidAccessToken()
    expect(token).toBe(jwt({ sub: "u1" }))
    expect(calls[0]!.url).toBe("/auth/refresh")
    expect(calls[0]!.init?.method).toBe("POST")
    expect(new Headers(calls[0]!.init?.headers).get("X-Ficium-Auth")).toBe("1")
    expect(calls[0]!.init?.credentials).toBe("same-origin")
    expect(new Headers(calls[1]!.init?.headers).get("Authorization")).toBe(`Bearer ${token}`)

    // Bank, role and name come from /session, not the token.
    const p = auth.getTokenPayload()!
    expect(p.institution_id).toBe("inst-1")
    expect(p.user_role).toBe("institution_admin")
    expect(p.display_name).toBe("A Banker")
  })

  it("no Worker session: no token, nothing left behind", async () => {
    replies["/auth/refresh"] = () => new Response('{"error":"no_session"}', { status: 401 })
    const auth = await load()
    expect(await auth.getValidAccessToken()).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })

  it("never keeps a refresh token in the page", async () => {
    replies["/auth/refresh"] = () => new Response(JSON.stringify({ access_token: "a.b.c", expires_in: 300, refresh_token: "LEAK" }))
    replies["https://api.test/session"] = () => new Response(JSON.stringify(SESSION))
    const auth = await load()
    await auth.getValidAccessToken()
    for (let i = 0; i < sessionStorage.length; i++) {
      expect(sessionStorage.getItem(sessionStorage.key(i)!)).not.toContain("LEAK")
    }
  })

  it("sign-out ends the session through the Worker and clears the tab", async () => {
    replies["/auth/logout"] = () => new Response(null, { status: 204 })
    const auth = await load()
    sessionStorage.setItem("ficium_at", "x.y.z")
    sessionStorage.setItem("ficium_ctx", "{}")
    await auth.signOut()
    expect(calls[0]!.url).toBe("/auth/logout")
    expect(new Headers(calls[0]!.init?.headers).get("X-Ficium-Auth")).toBe("1")
    expect(sessionStorage.length).toBe(0)
  })

  it("sign-in hands the browser to the Worker with a path to come back to", async () => {
    const assign = vi.fn()
    vi.stubGlobal("location", { ...window.location, assign })
    const auth = await load()
    auth.startSignIn("/deals/7")
    expect(assign).toHaveBeenCalledWith("/auth/login?return=%2Fdeals%2F7")
  })

  it("there is no other sign-in: no password is ever sent from the page", async () => {
    const auth = await load()
    expect(Object.keys(auth)).not.toContain("signIn")
    expect(Object.keys(auth)).not.toContain("authMode")
  })
})

describe("when Ficium does not answer", () => {
  it("a token without the person's bank and role is not kept: they would read that they have no access", async () => {
    replies["/auth/refresh"] = () => new Response(JSON.stringify({ access_token: jwt({ sub: "u1" }), expires_in: 300 }))
    replies["https://api.test/session"] = () => new Response("{}", { status: 503 })
    const auth = await load()
    await expect(auth.getValidAccessToken()).rejects.toThrow(auth.SignInUnreachable)
    expect(sessionStorage.length).toBe(0)

    replies["https://api.test/session"] = () => new Response(JSON.stringify(SESSION))
    auth.__resetRefreshCircuitForTests()
    expect(await auth.getValidAccessToken()).toBe(jwt({ sub: "u1" }))
    expect(auth.getTokenPayload()!.user_role).toBe("institution_admin")
  })
})
