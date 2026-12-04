import { beforeEach, describe, expect, it } from "vitest"
import { checkExplainRequest, clientIp, explainGuardSizeForTests, resetExplainGuardForTests } from "./explain-guard"

type Env = Record<string, string | undefined>
const call = (o: { origin?: string; referer?: string; ip?: string; env?: Env; now?: number }) =>
  checkExplainRequest({ ip: "1.1.1.1", env: {}, now: 0, ...o })

beforeEach(resetExplainGuardForTests)

describe("origin check", () => {
  it.each(["http://localhost:5173", "http://127.0.0.1:4173", "https://localhost:9999"])(
    "allows %s by default",
    (origin) => {
      expect(call({ origin })).toBeNull()
      expect(call({ origin, env: { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "  " } })).toBeNull()
    },
  )

  it("rejects a foreign origin with 403", () => {
    expect(call({ origin: "http://evil.example" })).toEqual({
      status: 403,
      json: { error: "Origin not allowed." },
    })
  })

  it("rejects lookalike local hosts and non-http schemes", () => {
    for (const origin of ["http://localhost.evil.example", "ftp://localhost", "file://", "null"]) {
      expect(call({ origin })?.status).toBe(403)
    }
  })

  it("uses only the env list when set", () => {
    const env = { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: " https://midbook.example , ,http://other.example" }
    expect(call({ origin: "https://midbook.example", env })).toBeNull()
    expect(call({ origin: "http://other.example", env })).toBeNull()
    expect(call({ origin: "http://localhost:5173", env })?.status).toBe(403)
    expect(call({ origin: "http://midbook.example", env })?.status).toBe(403)
    expect(call({ origin: "https://midbook.example:8443", env })?.status).toBe(403)
    const withLocal = { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://midbook.example,http://localhost:5173" }
    expect(call({ origin: "http://localhost:5173", env: withLocal })).toBeNull()
    expect(call({ origin: "http://localhost", env: withLocal })?.status).toBe(403)
  })

  it("does not treat * or null in the env as a wildcard", () => {
    const env = { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "*,null" }
    expect(call({ origin: "https://anything.example", env })?.status).toBe(403)
    expect(call({ origin: "null", env })?.status).toBe(403)
  })

  it("does not fall through to Referer when Origin is present and wrong", () => {
    const env = { MIDBOOK_EXPLAIN_ALLOWED_ORIGINS: "https://midbook.example" }
    expect(call({ origin: "http://evil.example", referer: "https://midbook.example/app", env })?.status).toBe(403)
  })

  it("falls back to the Referer origin, ignoring the path", () => {
    expect(call({ referer: "http://localhost:5173/app?demo=1" })).toBeNull()
    expect(call({ referer: "http://evil.example/http://localhost:5173/" })?.status).toBe(403)
    expect(call({ referer: "not a url" })?.status).toBe(403)
  })

  it("rejects when both are missing", () => {
    expect(call({})?.status).toBe(403)
  })
})

describe("rate limit", () => {
  const env = { MIDBOOK_EXPLAIN_RATE_LIMIT: "2", MIDBOOK_EXPLAIN_RATE_WINDOW_MS: "1000" }
  const origin = "http://localhost:5173"

  it("allows N, then 429 with Retry-After, per IP, and resets after the window", () => {
    expect(call({ origin, env, now: 0 })).toBeNull()
    expect(call({ origin, env, now: 100 })).toBeNull()
    expect(call({ origin, env, now: 200 })).toEqual({
      status: 429,
      json: { error: "Rate limit exceeded." },
      headers: { "Retry-After": "1" },
    })
    expect(call({ origin, env, now: 300 })?.status).toBe(429)
    expect(call({ origin, env, ip: "2.2.2.2", now: 300 })).toBeNull()
    expect(call({ origin, env, now: 1000 })).toBeNull()
  })

  it("does not count origin-rejected requests", () => {
    for (let i = 0; i < 5; i++) call({ origin: "http://evil.example", env })
    expect(call({ origin, env })).toBeNull()
  })

  it("uses defaults (30 per 60s) for invalid values", () => {
    for (const bad of ["", "abc", "0", "-5", "1.5"]) {
      resetExplainGuardForTests()
      const e = { MIDBOOK_EXPLAIN_RATE_LIMIT: bad, MIDBOOK_EXPLAIN_RATE_WINDOW_MS: bad }
      for (let i = 0; i < 30; i++) expect(call({ origin, env: e, now: i })).toBeNull()
      const over = call({ origin, env: e, now: 31 })
      expect(over?.status).toBe(429)
      expect(over?.headers).toEqual({ "Retry-After": "60" })
      expect(call({ origin, env: e, now: 60_000 })).toBeNull()
    }
  })

  it("shares a budget between ::ffff:127.0.0.1 and 127.0.0.1", () => {
    const e = { MIDBOOK_EXPLAIN_RATE_LIMIT: "1" }
    expect(call({ origin, env: e, ip: clientIp({}, undefined, "::ffff:127.0.0.1") })).toBeNull()
    expect(call({ origin, env: e, ip: clientIp({}, undefined, "127.0.0.1") })?.status).toBe(429)
  })

  it("bounds the tracked ips and keeps the per-request sweep cheap under unique-ip floods", () => {
    const start = performance.now()
    for (let i = 0; i < 60_000; i++) expect(call({ origin, ip: `10.${i >> 16}.${(i >> 8) & 255}.${i & 255}`, now: 1 })).toBeNull()
    expect(explainGuardSizeForTests()).toBeLessThanOrEqual(10_000)
    expect(performance.now() - start).toBeLessThan(3_000)
  })

  it("drops expired windows from the front without touching live ones", () => {
    const e = { MIDBOOK_EXPLAIN_RATE_LIMIT: "1" }
    expect(call({ origin, env: e, ip: "1.1.1.1", now: 0 })).toBeNull()
    expect(call({ origin, env: e, ip: "2.2.2.2", now: 50_000 })).toBeNull()
    expect(call({ origin, env: e, ip: "3.3.3.3", now: 61_000 })).toBeNull()
    expect(explainGuardSizeForTests()).toBe(2)
    expect(call({ origin, env: e, ip: "2.2.2.2", now: 61_000 })?.status).toBe(429)
  })

  it("puts requests without an ip in one limited bucket", () => {
    const e = { MIDBOOK_EXPLAIN_RATE_LIMIT: "1" }
    expect(call({ origin, env: e, ip: clientIp({}, undefined, undefined) })).toBeNull()
    expect(call({ origin, env: e, ip: clientIp({}, "", undefined) })?.status).toBe(429)
  })
})

describe("clientIp", () => {
  const on = { MIDBOOK_TRUST_PROXY: "1" }

  it("ignores X-Forwarded-For unless MIDBOOK_TRUST_PROXY is exactly 1", () => {
    for (const env of [{}, { MIDBOOK_TRUST_PROXY: "true" }, { MIDBOOK_TRUST_PROXY: "0" }, { MIDBOOK_TRUST_PROXY: " 1" }]) {
      expect(clientIp(env, "1.2.3.4, 9.9.9.9", "127.0.0.1")).toBe("127.0.0.1")
    }
    expect(clientIp({}, "1.2.3.4", undefined)).toBe("unknown")
  })

  it("shares one bucket across spoofed headers from one socket when off", () => {
    const e = { MIDBOOK_EXPLAIN_RATE_LIMIT: "1" }
    const origin = "http://localhost:5173"
    expect(call({ origin, env: e, ip: clientIp(e, "1.1.1.1", "127.0.0.1") })).toBeNull()
    expect(call({ origin, env: e, ip: clientIp(e, "2.2.2.2", "127.0.0.1") })?.status).toBe(429)
  })

  it("uses only the rightmost hop when on, ignoring the leftmost spoof", () => {
    expect(clientIp(on, "1.2.3.4, 9.9.9.9", "127.0.0.1")).toBe("9.9.9.9")
    expect(clientIp(on, " 9.9.9.9 ", "127.0.0.1")).toBe("9.9.9.9")
    expect(clientIp(on, "1.2.3.4, ::ffff:9.9.9.9", "127.0.0.1")).toBe("9.9.9.9")
  })

  it("falls back to the socket address when on but the header is missing or its last hop is empty", () => {
    expect(clientIp(on, undefined, "::ffff:10.1.2.3")).toBe("10.1.2.3")
    expect(clientIp(on, "", "10.1.2.3")).toBe("10.1.2.3")
    expect(clientIp(on, "1.2.3.4,", "10.1.2.3")).toBe("10.1.2.3")
    expect(clientIp(on, undefined, undefined)).toBe("unknown")
  })
})
