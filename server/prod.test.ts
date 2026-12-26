import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { request, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import { gunzipSync } from "node:zlib"
import { generatePrivateKey } from "viem/accounts"
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildExplainInput } from "../src/lib/explain"
import { groupLegs } from "../src/lib/hedge"
import { resetAuditGuardForTests } from "./api/audit-route.ts"
import { resetExecuteGuardForTests } from "./api/execute-route.ts"
import { resetNewsForTests } from "./api/news-route.ts"
import { resetPolymarketForTests } from "./api/polymarket-route.ts"
import { resetExplainGuardForTests } from "./explain-guard.ts"
import { createFreezeStore } from "./execute/freeze.ts"
import { createLedger } from "./execute/ledger.ts"
import { recordingAudit } from "./audit/recording.ts"
import type { AuditService } from "./audit/service.ts"
import { createProdServer } from "./prod-server.ts"
import { SECURITY_HEADERS } from "./security-headers.ts"

const INDEX = "<!doctype html><title>midbook</title>"
const SHELL = "<!doctype html><title>midbook shell</title>"
const dist = mkdtempSync(path.join(tmpdir(), "midbook-dist-"))
mkdirSync(path.join(dist, "assets"))
writeFileSync(path.join(dist, "index.html"), INDEX)
writeFileSync(path.join(dist, "shell.html"), SHELL)
writeFileSync(path.join(dist, "sitemap.xml"), "<urlset/>")
writeFileSync(path.join(dist, "assets", "app-abc123.js"), "console.log(1)")
writeFileSync(path.join(dist, "assets", "app-abc123.css"), "body{}")

const explainInput = buildExplainInput(
  groupLegs(
    [
      {
        coin: "HYPE",
        szi: "-6650",
        entryPx: "1",
        positionValue: "422873.5",
        unrealizedPnl: "0",
        leverage: { type: "cross", value: 3 },
        liquidationPx: "70",
        cumFunding: { sinceOpen: "-123.45" },
      },
    ],
    [{ coin: "HYPE", total: "27985", hold: "0" }],
    { HYPE: { markPx: 63.59, funding: 0.00002 } },
  )[0],
  { accountValue: "100000", totalMarginUsed: "25000" },
)

const draft = (n = 1) => ({
  type: "draft_event",
  eventId: `ETH-${n}:drafted`,
  kind: "drafted",
  underlying: "ETH",
  market: "ETH",
  side: "sell",
  notionalUsd: 90,
  decision: "allow",
  reason: "within_caps",
  scope: "demo",
})

type Res = { status: number; headers: Record<string, string | string[] | undefined>; body: string; closed: Promise<void> }

let server: Server | undefined
let base: { port: number }
let origin: string

async function start(opts: Partial<Parameters<typeof createProdServer>[0]> = {}) {
  server = createProdServer({
    distDir: dist,
    env: { MIDBOOK_AUDIT_OFFLINE: "1" },
    fetch: vi.fn<typeof fetch>(async () => {
      throw new Error("network is not allowed in tests")
    }),
    ...opts,
  })
  await new Promise<void>((r) => server!.listen(0, "127.0.0.1", r))
  base = { port: (server.address() as AddressInfo).port }
  origin = `http://127.0.0.1:${base.port}`
}

function call(method: string, url: string, init: { headers?: Record<string, string>; body?: string | Buffer } = {}): Promise<Res> {
  return new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: base.port, method, path: url, headers: init.headers, agent: false }, (res) => {
      const chunks: Buffer[] = []
      const closed = new Promise<void>((r) => res.socket.once("close", () => r()))
      res.on("data", (c: Buffer) => chunks.push(c))
      res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks).toString("utf8"), closed }))
      res.on("error", reject)
    })
    req.on("error", reject)
    req.end(init.body)
  })
}

const json = (r: Res) => JSON.parse(r.body)

beforeEach(() => {
  resetExplainGuardForTests()
  resetExecuteGuardForTests()
  resetAuditGuardForTests()
  resetPolymarketForTests()
  resetNewsForTests()
})
afterEach(async () => {
  if (server) {
    server.closeAllConnections()
    await new Promise((r) => server!.close(r))
    server = undefined
  }
})

describe("static", () => {
  it("serves files with the right content type and cache headers", async () => {
    await start()
    const js = await call("GET", "/assets/app-abc123.js")
    expect(js.status).toBe(200)
    expect(js.headers["content-type"]).toContain("text/javascript")
    expect(js.headers["cache-control"]).toContain("immutable")
    expect((await call("GET", "/assets/app-abc123.css")).headers["content-type"]).toContain("text/css")
    expect((await call("GET", "/sitemap.xml")).headers["content-type"]).toContain("application/xml")
    const index = await call("GET", "/")
    expect(index.body).toBe(INDEX)
    expect(index.headers["content-type"]).toContain("text/html")
    expect(index.headers["cache-control"]).toBe("no-cache")
  })

  it("sends the security headers on pages, files, errors and /api replies", async () => {
    await start()
    const replies = await Promise.all(["/", "/app", "/assets/app-abc123.js", "/missing.png", "/api/health", "/api/unknown"].map((u) => call("GET", u)))
    replies.push(await call("POST", "/api/mcp", { body: "{" }))
    for (const r of replies) {
      expect(r.headers["x-content-type-options"]).toBe("nosniff")
      expect(r.headers["x-frame-options"]).toBe("DENY")
      expect(r.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin")
      expect(r.headers["content-security-policy"]).toBe("frame-ancestors 'none'; base-uri 'self'; object-src 'none'")
      expect(r.headers["content-security-policy-report-only"]).toBe(SECURITY_HEADERS["Content-Security-Policy-Report-Only"])
      expect(r.headers["permissions-policy"]).toBe("camera=(), microphone=(), geolocation=()")
    }
  })

  it("serves the shell for client routes, with or without a trailing slash and a query", async () => {
    await start()
    for (const url of ["/intro", "/slides", "/app", "/app/", "/app?demo=1", "/App", "/app/c/abc-123", "/app/c/a.b", "/app/portfolio/?tab=positions", "/app/lp", "/app/plugins", "/app/strategies", "/app/prediction", "/app/settings?s=plugins"]) {
      const r = await call("GET", url)
      expect(r.status, url).toBe(200)
      expect(r.body, url).toBe(SHELL)
      expect(r.headers["cache-control"], url).toBe("no-cache")
    }
  })

  it("404s an unknown path with the shell, so the client shows its not-found page", async () => {
    await start()
    for (const url of ["/nope", "/nope/", "/nope?x=/app", "/app/nope", "/app/c", "/app/c/a/b", "/app/portfolio/x", "/application", "/x/app", "/assets", "/index.html", "/shell.html", "/nope.html"]) {
      const r = await call("GET", url)
      expect(r.status, url).toBe(404)
      expect(r.headers["content-type"], url).toContain("text/html")
      expect(r.body, url).toBe(SHELL)
      expect(r.headers["cache-control"], url).toBe("no-cache")
    }
  })

  it.each([
    ["//", "/"],
    ["///?utm=x", "/?utm=x"],
    ["/app//", "/app"],
    ["/APP//", "/APP"],
    ["//app", "/app"],
    ["//app///portfolio//?demo=1", "/app/portfolio?demo=1"],
    ["/%61pp", "/app"],
    ["/%61pp/", "/app"],
    ["/app//?next=//evil.example", "/app?next=//evil.example"],
    ["/app/c//a%2Fb", "/app/c/a%2Fb"],
    ["/app//c/%2F%2Fevil.example", "/app/c/%2F%2Fevil.example"],
    ["/app//c/x%0d%0aSet-Cookie:a", "/app/c/x%0D%0ASet-Cookie%3Aa"],
  ])("redirects %s, an odd spelling of a client route, to %s", async (url, location) => {
    await start()
    const r = await call("GET", url)
    expect(r.status).toBe(308)
    expect(r.headers.location).toBe(location)
    expect(r.headers["set-cookie"]).toBeUndefined()
    // One hop: the target is the page itself.
    expect((await call("GET", location)).status).toBe(200)
  })

  it("never redirects a path that names another host, and still 404s or 400s it", async () => {
    await start()
    for (const [url, status] of [
      ["//evil.example/x", 404],
      ["//evil.example", 404],
      ["///evil.example//app", 404],
      ["//evil.example/%2e%2e/app", 400],
      ["/%2f%2fevil.example/x", 404],
      ["/%2F%2Fevil.example/app", 404],
      ["/%5cevil.example", 400],
      ["/\\evil.example", 400],
      ["//user@evil.example/app", 404],
      ["/nope//", 404],
      ["//nope", 404],
      ["/app//nope", 404],
      ["//%2e%2e/app", 400],
      ["/app//%2e%2e", 400],
      ["/app//%2e/lp", 404],
      ["//.env", 404],
    ] as const) {
      const r = await call("GET", url)
      expect(r.status, url).toBe(status)
      expect(r.headers.location, url).toBeUndefined()
    }
  })

  it("404s a missing file with an extension instead of serving the SPA page", async () => {
    await start()
    for (const url of ["/assets/missing.js", "/llms.txt", "/feed.xml"]) {
      const r = await call("GET", url)
      expect(r.status, url).toBe(404)
      expect(r.body, url).not.toContain("midbook")
    }
  })

  it("gives unknown /api paths a JSON 404", async () => {
    await start()
    for (const url of ["/api/unknown", "/api", "/api/audit/x"]) {
      const r = await call("GET", url)
      expect(r.status).toBe(404)
      expect(r.headers["content-type"]).toContain("application/json")
      expect(json(r)).toEqual({ error: "Not found." })
    }
  })

  it("gives every spelling of an unmounted /api path a JSON 404, never the SPA page", async () => {
    await start()
    for (const url of ["/API/audit", "/Api/explain", "/api%2Faudit", "/%61pi/audit", "/%41PI"]) {
      const r = await call("GET", url)
      expect(r.status, url).toBe(404)
      expect(r.headers["content-type"], url).toContain("application/json")
      expect(r.body, url).not.toContain("midbook")
    }
  })

  it("does not serve dotfiles or symlinks that point outside dist", async () => {
    const outside = mkdtempSync(path.join(tmpdir(), "midbook-outside-"))
    writeFileSync(path.join(outside, "secret.txt"), "FAKE_SECRET=1")
    symlinkSync(path.join(outside, "secret.txt"), path.join(dist, "assets", "leak.txt"))
    writeFileSync(path.join(dist, ".env"), "FAKE_DOTENV=1")
    mkdirSync(path.join(dist, ".git"), { recursive: true })
    writeFileSync(path.join(dist, ".git", "config"), "FAKE_GIT=1")
    await start()
    for (const url of ["/assets/leak.txt", "/.env", "/.git/config", "/%2eenv", "/assets/.hidden"]) {
      const r = await call("GET", url)
      expect(r.status, url).toBe(404)
      expect(r.body, url).not.toContain("FAKE_")
    }
    rmSync(outside, { recursive: true, force: true })
  })

  it("never leaks files outside dist", async () => {
    await start()
    const pkg = readFileSync(path.resolve("package.json"), "utf8")
    for (const url of ["/../package.json", "/%2e%2e/package.json", "/%2E%2E%2Fpackage.json", "/assets/../../package.json", "/%00", "/a%00.js", "/..%5cpackage.json", "/%zz"]) {
      const r = await call("GET", url)
      expect(r.body, url).not.toContain(pkg.slice(0, 40))
      expect(r.status, url).toBeGreaterThanOrEqual(400)
      expect(r.status, url).toBeLessThan(500)
    }
  })

  it("answers non-GET/HEAD on static paths with 405", async () => {
    await start()
    for (const m of ["POST", "PUT", "DELETE"]) {
      const r = await call(m, "/app")
      expect(r.status).toBe(405)
      expect(r.headers.allow).toBe("GET, HEAD")
    }
  })

  it("compresses text for a client that accepts gzip, and only then", async () => {
    await start()
    const raw = async (url: string, encoding?: string) => {
      const res = await new Promise<{ headers: Res["headers"]; body: Buffer }>((resolve, reject) => {
        request({ host: "127.0.0.1", port: base.port, path: url, headers: encoding ? { "Accept-Encoding": encoding } : {}, agent: false }, (r) => {
          const chunks: Buffer[] = []
          r.on("data", (c: Buffer) => chunks.push(c)).on("end", () => resolve({ headers: r.headers, body: Buffer.concat(chunks) }))
        }).on("error", reject).end()
      })
      expect(res.headers["content-length"], url).toBe(String(res.body.length))
      return res
    }
    for (const [url, text] of [["/", INDEX], ["/app", SHELL], ["/nope", SHELL]]) {
      // Twice: the second answer comes from memory.
      for (let i = 0; i < 2; i++) {
        const r = await raw(url, "gzip, deflate, br")
        expect(r.headers["content-encoding"], url).toBe("gzip")
        expect(r.headers.vary, url).toBe("Accept-Encoding")
        expect(gunzipSync(r.body).toString(), url).toBe(text)
      }
      for (const encoding of [undefined, "identity", "br", "gzip;q=0", "gzip; q=0.0, br"]) {
        const r = await raw(url, encoding)
        expect(r.headers["content-encoding"], `${url} ${encoding}`).toBeUndefined()
        expect(r.body.toString(), `${url} ${encoding}`).toBe(text)
      }
    }
    writeFileSync(path.join(dist, "pic.png"), "png")
    expect((await raw("/pic.png", "gzip")).headers["content-encoding"]).toBeUndefined()
    // API replies are left alone.
    expect((await raw("/api/health", "gzip")).headers["content-encoding"]).toBeUndefined()
  })

  it("answers 304 to a repeat visit until the file changes", async () => {
    await start()
    const file = path.join(dist, "page.txt")
    writeFileSync(file, "one")
    const etag = (await call("GET", "/page.txt")).headers.etag as string
    const repeat = await call("GET", "/page.txt", { headers: { "If-None-Match": `"other", ${etag}` } })
    expect(repeat.status).toBe(304)
    expect(repeat.body).toBe("")
    expect(repeat.headers["cache-control"]).toBe("no-cache")
    expect(repeat.headers["x-frame-options"]).toBe("DENY")
    // A rebuild under the running server: new bytes, also for a client that gets them compressed.
    await call("GET", "/page.txt", { headers: { "Accept-Encoding": "gzip" } })
    writeFileSync(file, "second")
    expect((await call("GET", "/page.txt", { headers: { "If-None-Match": etag } })).body).toBe("second")
    const zipped = await fetch(`${origin}/page.txt`)
    expect(zipped.headers.get("content-encoding")).toBe("gzip")
    expect(await zipped.text()).toBe("second")
  })

  it("never answers a missing page with 304", async () => {
    await start()
    const etag = (await call("GET", "/app")).headers.etag as string
    const r = await call("GET", "/nope", { headers: { "If-None-Match": etag } })
    expect(r.status).toBe(404)
    expect(r.headers.etag).toBeUndefined()
  })

  it("supports HEAD without a body", async () => {
    await start()
    const r = await call("HEAD", "/")
    expect(r.status).toBe(200)
    expect(r.body).toBe("")
    expect(r.headers["content-length"]).toBe(String(INDEX.length))
  })
})

describe("/api/explain", () => {
  const post = (headers: Record<string, string>, body: string = JSON.stringify({ input: explainInput })) =>
    call("POST", "/api/explain", { headers: { "content-type": "application/json", ...headers }, body })

  it("403s a missing or wrong Origin", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://site.example" } })
    expect((await post({})).status).toBe(403)
    expect((await post({ origin: "https://evil.example" })).status).toBe(403)
  })

  it("returns the rule-based text for an allowed origin without a key, and never calls fetch", async () => {
    const f = vi.fn<typeof fetch>()
    await start({ fetch: f, env: { MIDBOOK_AUDIT_OFFLINE: "1", MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://site.example" } })
    const r = await post({ origin: "https://site.example" })
    expect(r.status).toBe(200)
    expect(json(r)).toMatchObject({ source: "template" })
    expect(f).not.toHaveBeenCalled()
  })

  it("uses the injected fetch when a (fake) key is set", async () => {
    const f = vi.fn<typeof fetch>(async () => new Response("{}", { status: 500 }))
    await start({ fetch: f, env: { MIDBOOK_AUDIT_OFFLINE: "1", OPENROUTER_API_KEY: "fake-key", MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://site.example" } })
    const r = await post({ origin: "https://site.example" })
    expect(f).toHaveBeenCalledTimes(1)
    expect(json(r)).toMatchObject({ source: "template" })
  })

  it("429s with Retry-After past the limit", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://site.example", MIDBOOK_EXPLAIN_RATE_LIMIT: "2" } })
    const h = { origin: "https://site.example" }
    expect((await post(h)).status).toBe(200)
    expect((await post(h)).status).toBe(200)
    const r = await post(h)
    expect(r.status).toBe(429)
    expect(Number(r.headers["retry-after"])).toBeGreaterThanOrEqual(1)
  })

  it("keys the limiter on the socket address when MIDBOOK_TRUST_PROXY is off, ignoring a spoofed X-Forwarded-For", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://site.example", MIDBOOK_EXPLAIN_RATE_LIMIT: "1" } })
    expect((await post({ origin: "https://site.example", "x-forwarded-for": "1.1.1.1" })).status).toBe(200)
    expect((await post({ origin: "https://site.example", "x-forwarded-for": "2.2.2.2" })).status).toBe(429)
  })

  it("keys on the rightmost X-Forwarded-For hop when MIDBOOK_TRUST_PROXY=1", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://site.example", MIDBOOK_EXPLAIN_RATE_LIMIT: "1", MIDBOOK_TRUST_PROXY: "1" } })
    const h = (xff: string) => ({ origin: "https://site.example", "x-forwarded-for": xff })
    expect((await post(h("1.2.3.4, 9.9.9.9"))).status).toBe(200)
    expect((await post(h("5.6.7.8, 9.9.9.9"))).status).toBe(429)
    expect((await post(h("1.2.3.4, 8.8.8.8"))).status).toBe(200)
  })

  it("405s GET", async () => {
    await start()
    expect((await call("GET", "/api/explain")).status).toBe(405)
  })

  it("rejects a body over 16 KB with 400 and a fixed message", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://site.example" } })
    const big = JSON.stringify({ input: explainInput, pad: "x".repeat(16 * 1024) })
    const r = await post({ origin: "https://site.example" }, big)
    expect(r.status).toBe(400)
    expect(json(r)).toEqual({ error: "Body must be { input } with a valid explain input." })
  })
})

describe("/api/audit", () => {
  const recordingService = () => recordingAudit(() => new Date("2026-12-05T10:00:00.000Z"))
  const online = (auditService: AuditService) => ({ auditService, env: {} })
  const post = (body: string | Buffer, headers: Record<string, string> = {}) =>
    call("POST", "/api/audit", { headers: { origin, "content-type": "application/json", ...headers }, body })

  it("403s a cross-origin or missing Origin", async () => {
    const { audit, recorded } = recordingService()
    await start(online(audit))
    expect((await post(JSON.stringify(draft()), { origin: "http://evil.example" })).status).toBe(403)
    const noOrigin = await call("POST", "/api/audit", { headers: { "content-type": "application/json" }, body: JSON.stringify(draft()) })
    expect(noOrigin.status).toBe(403)
    expect(recorded).toHaveLength(0)
  })

  it("refuses an approved or rejected record for an M6-denied intent, as live seq 6 and 9 were", async () => {
    const { audit, recorded } = recordingService()
    await start(online(audit))
    for (const kind of ["approved", "rejected"]) {
      const denied = { ...draft(2), eventId: `ETH-2:${kind}`, kind, notionalUsd: 9000, decision: "deny", reason: "over_order_cap" }
      // An approval has no token (a denied intent never gets one); a rejection is refused by M6.
      const status = kind === "approved" ? 403 : 400
      const r = await post(JSON.stringify(denied))
      expect(r.status).toBe(status)
      // A forged allow on an over-cap notional is refused too.
      const forged = { ...denied, eventId: `ETH-3:${kind}`, decision: "allow", reason: "within_caps" }
      expect((await post(JSON.stringify(forged))).status).toBe(status)
    }
    expect(recorded).toHaveLength(0)
    const ok = await post(JSON.stringify({ ...draft(4), eventId: "ETH-4:rejected", kind: "rejected" }))
    expect(ok.status).toBe(200)
    expect(recorded).toHaveLength(1)
  })

  it("415s a bad content-type", async () => {
    await start(online(recordingService().audit))
    const r = await post(JSON.stringify(draft()), { "content-type": "text/plain" })
    expect(r.status).toBe(415)
    expect(json(r)).toEqual({ ok: false, error: "unsupported_media_type" })
  })

  it("413s over 4 KB with Connection: close and drops the socket", async () => {
    const { audit, recorded } = recordingService()
    await start(online(audit))
    const r = await post(" ".repeat(4097))
    expect(r.status).toBe(413)
    expect(r.headers.connection).toBe("close")
    expect(json(r)).toEqual({ ok: false, error: "body_too_large" })
    await r.closed
    expect(recorded).toHaveLength(0)
  })

  it("413s an oversize chunked body too", async () => {
    await start(online(recordingService().audit))
    const r = await new Promise<Res>((resolve, reject) => {
      const req = request(
        { host: "127.0.0.1", port: base.port, method: "POST", path: "/api/audit", agent: false, headers: { origin, "content-type": "application/json" } },
        (res) => {
          const chunks: Buffer[] = []
          const closed = new Promise<void>((c) => res.socket.once("close", () => c()))
          res.on("data", (c: Buffer) => chunks.push(c))
          res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks).toString(), closed }))
        },
      )
      req.on("error", reject)
      req.write(" ".repeat(3000))
      req.write(" ".repeat(3000))
      req.end()
    })
    expect(r.status).toBe(413)
    expect(r.headers.connection).toBe("close")
  })

  it("passes the size check at exactly 4096 bytes", async () => {
    const { audit, recorded } = recordingService()
    await start(online(audit))
    const body = JSON.stringify(draft()).padEnd(4096, " ")
    expect(Buffer.byteLength(body)).toBe(4096)
    const r = await post(body)
    expect(r.status).toBe(200)
    expect(recorded).toHaveLength(1)
  })

  it("400s invalid JSON and non-allowlisted bodies", async () => {
    const { audit, recorded } = recordingService()
    await start(online(audit))
    const cases = [
      "{not json",
      JSON.stringify({ ...draft(), reason: "free text reason" }),
      JSON.stringify({ ...draft(), type: "hedge_event" }),
      JSON.stringify({ ...draft(), extra: 1 }),
      '{"__proto__":{"polluted":true},' + JSON.stringify(draft()).slice(1),
      JSON.stringify([draft()]),
    ]
    for (const body of cases) {
      const r = await post(body)
      expect(r.status, body).toBe(400)
      expect(json(r)).toEqual({ ok: false, error: "invalid_event" })
    }
    expect(recorded).toHaveLength(0)
  })

  it("accepts a valid draft event and returns the first result for a duplicate eventId", async () => {
    const { audit, recorded } = recordingService()
    await start(online(audit))
    const first = await post(JSON.stringify(draft()))
    expect(first.status).toBe(200)
    expect(json(first)).toMatchObject({ ok: true, sequenceNumber: 1 })
    const second = await post(JSON.stringify(draft()))
    expect(second.status).toBe(200)
    expect(json(second)).toMatchObject({ ok: true, sequenceNumber: 1, duplicate: true })
    expect(recorded).toHaveLength(1)
  })

  it("keeps accepting posts past 25, dropping the oldest from the list", async () => {
    const { audit, recorded } = recordingService()
    await start(online(audit))
    for (let i = 1; i <= 26; i++) expect((await post(JSON.stringify(draft(i)))).status).toBe(200)
    expect(recorded).toHaveLength(26)
    expect((await audit.list()).events).toHaveLength(25)
  })

  it("429s rate_limited with Retry-After after MIDBOOK_AUDIT_RATE_LIMIT posts from one IP", async () => {
    const { audit, recorded } = recordingService()
    await start({ ...online(audit), env: { MIDBOOK_AUDIT_RATE_LIMIT: "2" } })
    expect((await post(JSON.stringify(draft(1)))).status).toBe(200)
    expect((await post(JSON.stringify(draft(2)))).status).toBe(200)
    const r = await post(JSON.stringify(draft(3)))
    expect(r.status).toBe(429)
    expect(json(r)).toEqual({ ok: false, error: "rate_limited" })
    expect(r.headers["retry-after"]).toBeDefined()
    expect(recorded).toHaveLength(2)
  })

  it("is offline when MIDBOOK_AUDIT_OFFLINE=1: POST 503, GET empty, service untouched", async () => {
    const svc: AuditService = { list: vi.fn(), post: vi.fn(), recorded: vi.fn() }
    await start({ auditService: svc, env: { MIDBOOK_AUDIT_OFFLINE: "1" } })
    const p = await post(JSON.stringify(draft()))
    expect(p.status).toBe(503)
    expect(json(p)).toEqual({ ok: false, error: "not_configured" })
    const g = await call("GET", "/api/audit")
    expect(g.status).toBe(200)
    expect(json(g)).toEqual({ configured: false, events: [] })
    expect(svc.list).not.toHaveBeenCalled()
    expect(svc.post).not.toHaveBeenCalled()
  })

  it("builds its own audit service offline without reading operator env", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1" } })
    expect((await call("GET", "/api/audit")).status).toBe(200)
    expect((await post(JSON.stringify(draft()))).status).toBe(503)
  })

  it("lists through the service on GET", async () => {
    await start(online(recordingService().audit))
    await post(JSON.stringify(draft()))
    const r = await call("GET", "/api/audit")
    expect(r.status).toBe(200)
    expect(json(r)).toMatchObject({ configured: true, events: [{ sequenceNumber: 1, envelope: { event: { eventId: draft().eventId } } }] })
  })

  it("405s other methods", async () => {
    await start(online(recordingService().audit))
    for (const m of ["PUT", "DELETE", "PATCH"]) expect((await call(m, "/api/audit")).status).toBe(405)
  })

  it("never echoes error text", async () => {
    const boom: AuditService = {
      list: async () => {
        throw new Error("SECRET=abc")
      },
      post: async () => {
        throw new Error("SECRET=abc")
      },
      recorded: async () => null,
    }
    await start(online(boom))
    const g = await call("GET", "/api/audit")
    const p = await post(JSON.stringify(draft()))
    expect(g.status).toBe(502)
    expect(json(g)).toEqual({ ok: false, error: "internal_error" })
    expect(p.status).toBe(502)
    expect(json(p)).toEqual({ ok: false, error: "internal_error" })
    expect(g.body + p.body).not.toContain("SECRET")
  })
})

describe("/api/execute", () => {
  const NOW = new Date("2026-12-05T10:00:00.000Z")
  const INFO = "https://api.hyperliquid-testnet.xyz/info"
  const EXCHANGE = "https://api.hyperliquid-testnet.xyz/exchange"
  const body = { eventId: "SOL-1764928800000:approved", underlying: "SOL", market: "SOL", side: "sell", notionalUsd: 15, scope: "demo" }
  const approved = { type: "draft_event", kind: "approved", decision: "allow", reason: "within_caps", ...body }
  const filled = { status: "ok", response: { type: "order", data: { statuses: [{ filled: { totalSz: "0.15", avgPx: "99.95", oid: 123 } }] } } }

  let key: string
  let ledgerDir: string
  let recorded: string[]
  let recordedAudit: AuditService
  let hl: ReturnType<typeof vi.fn<(url: string, init: RequestInit) => Promise<Response>>>
  beforeEach(() => {
    key = generatePrivateKey()
    ledgerDir = mkdtempSync(path.join(tmpdir(), "midbook-ledger-"))
    ;({ audit: recordedAudit, recorded } = recordingAudit(() => NOW))
    // Mocked Hyperliquid testnet: never the network.
    hl = vi.fn(async (url: string, init: RequestInit) => {
      if (url === INFO) {
        const type = JSON.parse(init.body as string).type
        return new Response(JSON.stringify(type === "meta" ? { universe: [{ name: "SOL", szDecimals: 2 }] } : { SOL: "100" }))
      }
      if (url === EXCHANGE) return new Response(JSON.stringify(filled))
      throw new Error(`unexpected ${url}`)
    })
  })
  afterEach(() => rmSync(ledgerDir, { recursive: true, force: true }))

  const startExecute = (env: Record<string, string | undefined>, auditService: AuditService = recordedAudit) =>
    start({
      env,
      auditService,
      ledger: createLedger(path.join(ledgerDir, "m7-daily.json")),
      freeze: createFreezeStore(path.join(ledgerDir, "m7-freeze.json")),
      fetch: hl as unknown as typeof fetch,
      now: () => NOW,
    })
  const postTo = (url: string, b: string, headers: Record<string, string> = {}) =>
    call("POST", url, { headers: { origin, "content-type": "application/json", ...headers }, body: b })
  const execute = (b: unknown = body, headers: Record<string, string> = {}) => postTo("/api/execute", JSON.stringify(b), headers)
  // Drafted, then approved with the token the drafted response carried: the real browser flow.
  const approve = async () => {
    const d = await postTo("/api/audit", JSON.stringify({ ...approved, kind: "drafted", eventId: "SOL-1764928800000:drafted" }))
    const token = json(d).approvalToken as string
    expect(token).toMatch(/^[0-9a-f]{64}$/)
    const a = await postTo("/api/audit", JSON.stringify(approved), { "x-midbook-approval": token })
    return { token, status: a.status }
  }
  const exchangeCalls = () => hl.mock.calls.filter(([url]) => url === EXCHANGE)

  it("executes an approval recorded through this server's /api/audit, on the same AuditService", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    expect((await approve()).status).toBe(200)
    const r = await execute()
    expect(r.status).toBe(200)
    expect(json(r)).toMatchObject({ ok: true, status: "filled", orderId: 123, filledSize: "0.15", avgPrice: "99.95" })
    expect(exchangeCalls()).toHaveLength(1)
    // Drafted, approved and executed messages, all through the one service.
    expect(recorded).toHaveLength(3)
    expect(recorded[2]).toContain('"type":"executed"')
    expect(r.body).not.toContain(key.slice(2))
  })

  describe("finality survives an audit flood", () => {
    const post = (e: object, headers: Record<string, string> = {}) => postTo("/api/audit", JSON.stringify(e), headers)
    const intentEvent = (kind: string, over: object = {}) => ({ ...approved, kind, eventId: `${body.eventId.split(":")[0]}:${kind}`, ...over })
    const denied = intentEvent("denied", { decision: "deny", reason: "over_order_cap" })
    const other = (n: number, kind = "drafted") => ({ ...approved, kind, eventId: `FLD-${n}:${kind}` })
    const floodEnv = () => ({ HL_TESTNET_AGENT_KEY: key, MIDBOOK_AUDIT_RATE_LIMIT: "100000" })

    it("flood 1: an intent denied after its approval stays refused after 1001 later distinct posts", async () => {
      await startExecute(floodEnv())
      expect((await approve()).status).toBe(200)
      expect((await post(denied)).status).toBe(200)
      expect(json(await execute())).toMatchObject({ ok: false, error: "denied" })
      for (let i = 0; i < 1001; i++) expect((await post(other(i))).status).toBe(200)
      const r = await execute()
      expect(r.status).toBe(409)
      expect(json(r)).toMatchObject({ ok: false, error: "denied" })
      expect(exchangeCalls()).toHaveLength(0)
    })

    it("flood 1b: a denied intent gets no token and no approval record, and cannot execute", async () => {
      await startExecute(floodEnv())
      expect((await post(denied)).status).toBe(200)
      const d = await post({ ...approved, kind: "drafted", eventId: "SOL-1764928800000:drafted" })
      expect(json(d).approvalToken).toBeUndefined()
      expect((await post(approved, { "x-midbook-approval": "0".repeat(64) })).status).toBeGreaterThanOrEqual(400)
      for (let i = 0; i < 1001; i++) await post(other(i))
      expect((await execute()).status).toBe(409)
      expect(exchangeCalls()).toHaveLength(0)
    })

    it("flood 2: a rejected intent cannot be re-approved after 501 other rejections and 600 drafted posts", async () => {
      await startExecute(floodEnv())
      const drafted = { ...approved, kind: "drafted", eventId: "SOL-1764928800000:drafted" }
      const first = json(await post(drafted)).approvalToken as string
      expect((await post({ ...approved, kind: "rejected", eventId: "SOL-1764928800000:rejected" })).status).toBe(200)
      for (let i = 0; i < 501; i++) expect((await post(other(i, "rejected"))).status).toBe(200)
      for (let i = 0; i < 600; i++) expect((await post(other(10_000 + i))).status).toBe(200)
      const replay = await post(drafted, { "x-midbook-approval": first })
      expect(json(replay).approvalToken).toBeUndefined()
      const a = await post(approved, { "x-midbook-approval": first })
      expect(a.status).toBeGreaterThanOrEqual(400)
      const r = await execute()
      expect(r.status).toBe(409)
      expect(json(r)).toMatchObject({ ok: false, error: "not_approved" })
      expect(exchangeCalls()).toHaveLength(0)
    })
  })

  it("a frozen server refuses /api/execute with 423 before Hyperliquid, and unfreezing restores it", async () => {
    const adminToken = "operator-token-for-test"
    await startExecute({ HL_TESTNET_AGENT_KEY: key, MIDBOOK_FREEZE_ADMIN_TOKEN: adminToken })
    await approve()
    expect(json(await call("GET", "/api/freeze", { headers: { "sec-fetch-site": "same-origin" } }))).toEqual({ ok: true, frozen: false, updatedAt: null })
    const f = await postTo("/api/freeze", '{"frozen":true}')
    expect(f.status).toBe(200)
    expect(json(f)).toMatchObject({ ok: true, frozen: true })
    const r = await execute()
    expect(r.status).toBe(423)
    expect(json(r)).toEqual({ ok: false, error: "frozen" })
    expect(hl).not.toHaveBeenCalled()
    // Without the operator token the server stays frozen.
    const refused = await postTo("/api/freeze", '{"frozen":false}')
    expect(refused.status).toBe(403)
    expect(json(refused)).toEqual({ ok: false, error: "unauthorized" })
    expect((await execute()).status).toBe(423)
    const unfrozen = await postTo("/api/freeze", '{"frozen":false}', { "x-midbook-freeze-token": adminToken })
    expect(unfrozen.status).toBe(200)
    expect(unfrozen.body).not.toContain(adminToken)
    expect(json(await execute())).toMatchObject({ ok: true, status: "filled" })
    expect(exchangeCalls()).toHaveLength(1)
  })

  it("refuses approved without a token over HTTP and never records it", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    const r = await postTo("/api/audit", JSON.stringify(approved))
    expect(r.status).toBe(403)
    expect(json(r)).toEqual({ ok: false, error: "approval_token_required" })
    expect(recorded).toHaveLength(0)
    expect((await execute()).status).toBe(409)
  })

  it("keeps the approval token out of the recorded events and of GET /api/audit", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    const { token } = await approve()
    for (const msg of recorded) expect(msg).not.toContain(token)
    expect((await call("GET", "/api/audit")).body).not.toContain(token)
    await execute()
    for (const msg of recorded) expect(msg).not.toContain(token)
  })

  it("refuses an intent this server never recorded an approval for", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    const r = await execute()
    expect(r.status).toBe(409)
    expect(json(r)).toEqual({ ok: false, error: "not_approved" })
    expect(exchangeCalls()).toHaveLength(0)
  })

  it("starts without HL_TESTNET_AGENT_KEY and answers not_configured without touching Hyperliquid", async () => {
    await startExecute({})
    expect((await approve()).status).toBe(200)
    const r = await execute()
    expect(r.status).toBe(503)
    expect(json(r)).toEqual({ ok: false, error: "not_configured" })
    expect(hl).not.toHaveBeenCalled()
  })

  it("answers not_configured on Vercel even with a key and a ledger path, because the day cap would be per instance", async () => {
    await startExecute({ VERCEL: "1", HL_TESTNET_AGENT_KEY: key, MIDBOOK_LEDGER_PATH: path.join(ledgerDir, "vercel.json") })
    expect((await approve()).status).toBe(200)
    const r = await execute()
    expect(r.status).toBe(503)
    expect(json(r)).toEqual({ ok: false, error: "not_configured" })
    expect(hl).not.toHaveBeenCalled()
    const hlConnector = (json(await call("GET", "/api/connectors")).connectors as { id: string; capabilities: { kind: string; status: string }[] }[]).find((c) => c.id === "hyperliquid")
    expect(hlConnector?.capabilities.find((c) => c.kind === "execute")?.status).toBe("not_configured")
  })

  it("never executes when MIDBOOK_AUDIT_OFFLINE=1", async () => {
    await startExecute({ MIDBOOK_AUDIT_OFFLINE: "1", HL_TESTNET_AGENT_KEY: key })
    const r = await execute()
    expect(r.status).toBe(503)
    expect(json(r)).toEqual({ ok: false, error: "not_configured" })
    expect(hl).not.toHaveBeenCalled()
  })

  it("403s a cross-origin or missing Origin", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    await approve()
    expect((await execute(body, { origin: "http://evil.example" })).status).toBe(403)
    const noOrigin = await call("POST", "/api/execute", { headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    expect(noOrigin.status).toBe(403)
    expect(json(noOrigin)).toEqual({ ok: false, error: "forbidden" })
    expect(hl).not.toHaveBeenCalled()
  })

  it("403s a disallowed origin before the body is read, and honours MIDBOOK_EXPLAIN_ALLOWED_ORIGINS", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key, MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://app.example" })
    const r = await execute()
    expect(r.status).toBe(403)
    expect(json(r)).toEqual({ ok: false, error: "forbidden" })
    expect(hl).not.toHaveBeenCalled()
  })

  it("429s over the per-IP limit with Retry-After, before any signing", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key, MIDBOOK_EXECUTE_RATE_LIMIT: "2" })
    for (let i = 0; i < 2; i++) expect((await execute()).status).toBe(409)
    const r = await execute()
    expect(r.status).toBe(429)
    expect(json(r)).toEqual({ ok: false, error: "rate_limited" })
    expect(Number(r.headers["retry-after"])).toBeGreaterThanOrEqual(1)
    expect(exchangeCalls()).toHaveLength(0)
  })

  it("defaults to 5 per window and keys on the socket address, ignoring X-Forwarded-For", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    for (let i = 0; i < 5; i++) expect((await execute(body, { "x-forwarded-for": `9.9.9.${i}` })).status).toBe(409)
    expect((await execute(body, { "x-forwarded-for": "9.9.9.99" })).status).toBe(429)
  })

  it("keys on the rightmost X-Forwarded-For hop when MIDBOOK_TRUST_PROXY=1", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key, MIDBOOK_TRUST_PROXY: "1", MIDBOOK_EXECUTE_RATE_LIMIT: "1" })
    expect((await execute(body, { "x-forwarded-for": "1.1.1.1, 5.5.5.5" })).status).toBe(409)
    // Same last hop, different client-supplied first hop: still limited.
    expect((await execute(body, { "x-forwarded-for": "2.2.2.2, 5.5.5.5" })).status).toBe(429)
    expect((await execute(body, { "x-forwarded-for": "1.1.1.1, 6.6.6.6" })).status).toBe(409)
  })

  it("415s a bad content-type, 400s bad JSON and 405s other methods", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    const ct = await execute(body, { "content-type": "text/plain" })
    expect(ct.status).toBe(415)
    expect(json(ct)).toEqual({ ok: false, error: "unsupported_media_type" })
    const bad = await postTo("/api/execute", "{not json")
    expect(bad.status).toBe(400)
    expect(json(bad)).toEqual({ ok: false, error: "invalid_request" })
    for (const m of ["GET", "PUT", "DELETE"]) expect((await call(m, "/api/execute", { headers: { origin } })).status).toBe(405)
    expect(hl).not.toHaveBeenCalled()
  })

  it("413s over 4 KB with Connection: close and drops the socket", async () => {
    await startExecute({ HL_TESTNET_AGENT_KEY: key })
    const r = await postTo("/api/execute", " ".repeat(4097))
    expect(r.status).toBe(413)
    expect(r.headers.connection).toBe("close")
    expect(json(r)).toEqual({ ok: false, error: "body_too_large" })
    await r.closed
    expect(hl).not.toHaveBeenCalled()
  })

  it("never echoes the key when it is malformed", async () => {
    const bad = `${key}ff`
    await startExecute({ HL_TESTNET_AGENT_KEY: bad })
    await approve()
    const r = await execute()
    expect(r.status).toBe(503)
    expect(json(r)).toEqual({ ok: false, error: "signer_unavailable" })
    expect(r.body).not.toContain(bad.slice(2, 40))
    expect(exchangeCalls()).toHaveLength(0)
  })
})

describe("/api/mcp and /api/x402/summary", () => {
  it("POST /api/mcp lists tools and returns a demo group summary", async () => {
    await start()
    const list = await call("POST", "/api/mcp", {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })
    expect(list.status).toBe(200)
    expect(json(list).result.tools.map((t: { name: string }) => t.name)).toEqual(["group_summary", "explain_group"])
    const summary = await call("POST", "/api/mcp", {
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "group_summary", arguments: { demo: true } } }),
    })
    const data = JSON.parse(json(summary).result.content[0].text)
    expect(data.source).toBe("demo")
    expect(data.groups.some((g: { underlying: string }) => g.underlying === "ETH")).toBe(true)
  })

  it("GET /api/x402/summary is 402 with an empty accepts list, and a PAYMENT-SIGNATURE does not settle it", async () => {
    await start()
    const r = await call("GET", "/api/x402/summary", { headers: { "PAYMENT-SIGNATURE": "not-a-payment" } })
    expect(r.status).toBe(402)
    expect(json(r).accepts).toEqual([])
    const raw = r.headers["payment-required"]
    const header = Array.isArray(raw) ? raw[0] : raw
    expect(header).toBeTruthy()
    expect(JSON.parse(Buffer.from(header!, "base64").toString("utf8"))).toEqual(json(r))
  })
})

describe("/api/polymarket/trending", () => {
  const GAMMA = readFileSync("server/polymarket/fixtures/gamma-markets.json", "utf8")

  it("serves a same-origin GET through the injected fetch, and 403s a cross-origin one before any fetch", async () => {
    const f = vi.fn<typeof fetch>(async () => new Response(GAMMA))
    await start({ fetch: f, env: {} })
    expect((await call("GET", "/api/polymarket/trending", { headers: { origin: "https://evil.example" } })).status).toBe(403)
    expect(f).not.toHaveBeenCalled()
    const r = await call("GET", "/api/polymarket/trending?underlyings=ETH", { headers: { "sec-fetch-site": "same-origin" } })
    expect(r.status).toBe(200)
    expect(json(r).markets.every((m: { underlying: string }) => m.underlying === "ETH")).toBe(true)
  })

  it("answers a fixed error offline without a fetch", async () => {
    const f = vi.fn<typeof fetch>()
    await start({ fetch: f })
    const r = await call("GET", "/api/polymarket/trending", { headers: { "sec-fetch-site": "same-origin" } })
    expect([r.status, json(r)]).toEqual([502, { ok: false, error: "upstream_failed" }])
    expect(f).not.toHaveBeenCalled()
  })
})

describe("/api/news", () => {
  const FEED = readFileSync("server/news/fixtures/coindesk.xml", "utf8")
  const same = { "sec-fetch-site": "same-origin" }

  it("serves a feed through the injected fetch, and 403s a cross-origin GET before any fetch", async () => {
    const f = vi.fn<typeof fetch>(async () => new Response(FEED))
    await start({ fetch: f, env: {} })
    expect((await call("GET", "/api/news/feed?source=coindesk", { headers: { origin: "https://evil.example" } })).status).toBe(403)
    expect(f).not.toHaveBeenCalled()
    const r = await call("GET", "/api/news/feed?source=coindesk", { headers: same })
    expect(r.status).toBe(200)
    expect(json(r).items).toHaveLength(5)
  })

  it("refuses an off-list article URL before any fetch, and answers a fixed error offline", async () => {
    const f = vi.fn<typeof fetch>()
    await start({ fetch: f })
    const off = await call("GET", `/api/news/article?url=${encodeURIComponent("https://127.0.0.1:3000/")}`, { headers: same })
    expect([off.status, json(off)]).toEqual([400, { ok: false, error: "url_not_allowed" }])
    const r = await call("GET", `/api/news/article?url=${encodeURIComponent("https://decrypt.co/1")}`, { headers: same })
    expect([r.status, json(r)]).toEqual([502, { ok: false, error: "upstream_failed" }])
    expect(f).not.toHaveBeenCalled()
  })

  it("shares one per-IP limit across both news routes", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", MIDBOOK_NEWS_RATE_LIMIT: "1" } })
    expect((await call("GET", "/api/news/feed?source=decrypt", { headers: same })).status).toBe(502)
    expect((await call("GET", "/api/news/article?url=x", { headers: same })).status).toBe(429)
  })
})

describe("one implementation", () => {
  it("the Vite plugins and the production server import the same route modules", () => {
    const read = (f: string) => readFileSync(path.resolve(f), "utf8")
    expect(read("server/vite-plugin.ts")).toContain("./api/explain-route.ts")
    expect(read("server/api/dev-plugin.ts")).toContain("./audit-route.ts")
    expect(read("server/prod-server.ts")).toContain("./api/explain-route.ts")
    expect(read("server/prod-server.ts")).toContain("./api/audit-route.ts")
    expect(read("server/api/dev-plugin.ts")).toContain("./execute-route.ts")
    expect(read("server/prod-server.ts")).toContain("./api/execute-route.ts")
    expect(read("server/prod-server.ts")).toContain("./mcp/http.ts")
    expect(read("server/mcp/vite-plugin.ts")).toContain("./http.ts")
    expect(read("server/polymarket/vite-plugin.ts")).toContain("../api/polymarket-route.ts")
    expect(read("server/prod-server.ts")).toContain("./api/polymarket-route.ts")
    expect(read("server/api/dev-plugin.ts")).toContain("./health-route.ts")
    expect(read("server/prod-server.ts")).toContain("./api/health-route.ts")
    expect(read("server/news/vite-plugin.ts")).toContain("../api/news-route.ts")
    expect(read("server/prod-server.ts")).toContain("./api/news-route.ts")
  })
})

afterAll(() => rmSync(dist, { recursive: true, force: true }))

describe("/api/health", () => {
  it("answers with exactly ok and the build commit, uncached, and nothing from the env", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", OPENROUTER_API_KEY: "sentinel-secret-value" } })
    const r = await call("GET", "/api/health")
    expect(r.status).toBe(200)
    expect(r.headers["content-type"]).toBe("application/json")
    expect(r.headers["cache-control"]).toBe("no-store")
    expect(json(r)).toEqual({ ok: true, commit: expect.stringMatching(/^([0-9a-f]{7,40}|unknown)$/) })
  })
})

describe("/api/connectors", () => {
  it("GET lists connectors from env presence only, and never echoes a value", async () => {
    await start({ env: { MIDBOOK_AUDIT_OFFLINE: "1", TELEGRAM_BOT_TOKEN: "sentinel-token", HL_TESTNET_AGENT_KEY: "sentinel-key" } })
    const r = await call("GET", "/api/connectors")
    expect(r.status).toBe(200)
    const body = json(r)
    expect(body.offline).toBe(true)
    const telegram = body.connectors.find((c: { id: string }) => c.id === "telegram")
    expect(telegram.status).toBe("configured")
    const hl = body.connectors.find((c: { id: string }) => c.id === "hyperliquid")
    expect(hl.capabilities[1].status).toBe("testnet")
    expect(r.body).not.toContain("sentinel")
  })

  it("405s POST", async () => {
    await start()
    expect((await call("POST", "/api/connectors")).status).toBe(405)
  })
})
