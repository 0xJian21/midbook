import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createServer, type Server } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createProdServer } from "../server/prod-server.ts"
import { SECURITY_HEADERS } from "../server/security-headers.ts"
import { auditDist, auditSite, localBase } from "./web-audit.ts"

let dist: string
let server: Server | undefined

async function listen(s: Server) {
  server = s
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r))
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}`
}
// The repo's own index.html and public/ files, served by the production handler without a build.
const audit = async () => auditSite(await listen(createProdServer({ distDir: dist, env: { MIDBOOK_AUDIT_OFFLINE: "1" } })))
const edit = (file: string, from: string, to: string) => {
  const before = readFileSync(path.join(dist, file), "utf8")
  expect(before).toContain(from)
  writeFileSync(path.join(dist, file), before.replace(from, to))
}

beforeEach(() => {
  dist = mkdtempSync(path.join(tmpdir(), "midbook-web-audit-"))
  cpSync("public", dist, { recursive: true })
  for (const file of ["index.html", "shell.html"]) cpSync("index.html", path.join(dist, file))
})
afterEach(async () => {
  vi.unstubAllGlobals()
  if (server) {
    server.closeAllConnections()
    await new Promise((r) => server!.close(r))
    server = undefined
  }
  rmSync(dist, { recursive: true, force: true })
})

describe("localBase", () => {
  it("accepts loopback http URLs", () => {
    expect(localBase("http://127.0.0.1:3000/app")).toBe("http://127.0.0.1:3000")
    expect(localBase("http://localhost:5173")).toBe("http://localhost:5173")
  })

  it("refuses every other target", () => {
    for (const t of ["https://midbook-beige.vercel.app", "http://example.com", "http://localhost@example.com", "http://127.0.0.1.example.com", "http://0.0.0.0", "file:///etc/passwd", "127.0.0.1", ""]) {
      expect(() => localBase(t), t).toThrow("refused")
    }
  })
})

describe("auditSite", () => {
  it("passes on the repo's index.html, robots.txt and sitemap.xml", async () => {
    expect(await audit()).toEqual([])
  })

  it.each([
    ["a missing head tag", "index.html", 'property="og:title"', 'property="x"', "/: no og:title"],
    ["another canonical", "index.html", 'rel="canonical" href="https://midbook-beige.vercel.app/"', 'rel="canonical" href="https://other.example/"', "/: og:url differs from canonical"],
    ["broken JSON-LD", "index.html", '"@context":', "@context:", "/: JSON-LD is missing, invalid or has another url"],
    ["an executable inline script", "index.html", "</head>", "<script>alert(1)</script></head>", "/: an inline script, which script-src 'self' would block"],
    ["a sitemap URL that robots.txt blocks", "robots.txt", "Disallow: /api/", "Disallow: /", "/sitemap.xml: https://midbook-beige.vercel.app/ is disallowed by robots.txt"],
    ["a sitemap URL on another site", "sitemap.xml", "</urlset>", "<url><loc>https://other.example/</loc></url></urlset>", "/sitemap.xml: https://other.example/ is not on the canonical origin"],
  ])("reports %s", async (_name, file, from, to, message) => {
    edit(file, from, to)
    expect(await audit()).toContain(message)
  })

  it("reports a missing file", async () => {
    rmSync(path.join(dist, "sitemap.xml"))
    expect(await audit()).toContain("/sitemap.xml: status 404, expected 200")
  })

  it("reports a server that answers every path with the page and 200", async () => {
    const prod = createProdServer({ distDir: dist, env: { MIDBOOK_AUDIT_OFFLINE: "1" } })
    const real = ["/robots.txt", "/sitemap.xml", "/apple-touch-icon.png", "/api/health", "/api/not-a-route"]
    const base = await listen(
      createServer((req, res) => {
        if (!real.includes(req.url!)) req.url = "/"
        prod.emit("request", req, res)
      }),
    )
    expect(await auditSite(base)).toEqual([
      ...["/not-a-page", "/app/not-a-page", "/llms.txt", "/not-a-file.xml"].map((p) => `${p}: status 200, expected 404`),
      "//: status 200 to null, expected 308 to /",
      "/app//?demo=1: status 200 to null, expected 308 to /app?demo=1",
      "//app//portfolio: status 200 to null, expected 308 to /app/portfolio",
      "/%61pp: status 200 to null, expected 308 to /app",
      "//evil.example/x: status 200 to null, expected 404 to null",
      "/%2F%2Fevil.example/x: status 200 to null, expected 404 to null",
    ])
  })

  it("reports a server that redirects to another host", async () => {
    const prod = createProdServer({ distDir: dist, env: { MIDBOOK_AUDIT_OFFLINE: "1" } })
    const base = await listen(
      createServer((req, res) => {
        if (!req.url!.startsWith("//")) return void prod.emit("request", req, res)
        res.writeHead(308, { location: req.url! }).end()
      }),
    )
    const failures = await auditSite(base)
    expect(failures).toContain("//evil.example/x: status 308 to //evil.example/x, expected 404 to null")
    expect(failures).toContain("//: status 308 to //, expected 308 to /")
  })

  it.each([
    ["Disallow: /app", ["/apple-touch-icon.png"]],
    ["Disallow: /*", ["/", "/apple-touch-icon.png", "/favicon.svg", "/src/main.tsx"]],
    ["Disallow: /*.svg$", ["/favicon.svg"]],
    ["Disallow: /*icon*.png", ["/apple-touch-icon.png"]],
    ["Disallow: /fav$", []],
    ["Disallow: /*.sv$", []],
    ["Disallow: /favicon-svg", []],
  ])("robots.txt with %s blocks %j", async (rule, blocked) => {
    edit("robots.txt", "Disallow: /app$", rule)
    const reported = (await audit()).filter((f) => f.startsWith("/robots.txt: "))
    expect(reported.sort()).toEqual(blocked.map((p) => `/robots.txt: blocks ${p}, which the landing page uses`))
  })

  it.each([
    ["status 503", 503, { ok: true, commit: "abc" }, "/api/health: status 503, expected 200"],
    ["ok: false", 200, { ok: false, commit: "abc" }, "/api/health: expected { ok: true, commit }"],
    ["no commit", 200, { ok: true }, "/api/health: expected { ok: true, commit }"],
    ["a body that is not JSON", 200, undefined, "/api/health: expected { ok: true, commit }"],
  ])("fails when health answers %s", async (_name, status, body, message) => {
    const prod = createProdServer({ distDir: dist, env: { MIDBOOK_AUDIT_OFFLINE: "1" } })
    const base = await listen(
      createServer((req, res) => {
        if (req.url !== "/api/health") return void prod.emit("request", req, res)
        for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value)
        res.writeHead(status, { "content-type": "application/json" }).end(body ? JSON.stringify(body) : "<html>")
      }),
    )
    expect(await auditSite(base)).toEqual([message])
  })

  // Port 80 is the case where text appended to the base could change the host, so fetch is replaced and nothing is sent.
  it.each([
    ["an opaque og:image", "data:x", "data:.attacker.example/x", "", "/: og:image is not on the canonical origin"],
    ["an opaque sitemap URL", "data:x", "", "data:.attacker.example/x", "/sitemap.xml: data:.attacker.example/x is not on the canonical origin"],
    ["an og:image path that names a host", "https://site.example/", "https://site.example//attacker.example/x", "", "//attacker.example/x: refused, not on http://127.0.0.1"],
    ["a sitemap path that names a host", "https://site.example/", "", "https://site.example//attacker.example/x", "//attacker.example/x: refused, not on http://127.0.0.1"],
    ["a path that is not a URL", "https://site.example/", "https://site.example//", "", "//: refused, not on http://127.0.0.1"],
  ])("stays on the target with %s", async (_name, canonical, image, loc, message) => {
    const requested: string[] = []
    vi.stubGlobal("fetch", async (input: string | URL) => {
      const url = new URL(input)
      requested.push(url.origin)
      if (url.pathname === "/sitemap.xml") return new Response(`<loc>${loc}</loc>`)
      return new Response(`<link rel="canonical" href="${canonical}"><meta property="og:image" content="${image}">`)
    })
    expect(await auditSite("http://127.0.0.1")).toContain(message)
    expect(new Set(requested)).toEqual(new Set(["http://127.0.0.1"]))
  })

  it("does not follow a redirect, and reports missing security headers", async () => {
    let followed = false
    const base = await listen(
      createServer((req, res) => {
        if (req.url === "/elsewhere") followed = true
        res.writeHead(302, { location: "/elsewhere" }).end()
      }),
    )
    const failures = await auditSite(base)
    expect(failures).toContain("/: status 302, expected 200")
    expect(failures).toContain("/: X-Frame-Options is missing or different")
    expect(followed).toBe(false)
  })
})

describe("auditDist", () => {
  it("passes on a built site", async () => {
    expect(await auditDist(dist)).toEqual([])
  })

  it("says to build first when there is no build", async () => {
    await expect(auditDist(path.join(dist, "missing"))).rejects.toThrow("run `pnpm build` first")
  })
})
