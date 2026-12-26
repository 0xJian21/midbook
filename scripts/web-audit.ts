// Checks the public web surface: head tags, robots.txt, sitemap.xml, client routes, redirects, real 404s, /api/health and the
// security headers.
// `pnpm web:audit` serves the built dist/ in this process, offline. `pnpm web:audit http://127.0.0.1:3000` checks a
// running `pnpm start`. Only a loopback http URL is accepted and redirects are not followed, so it never leaves this machine.
import { existsSync } from "node:fs"
import type { AddressInfo } from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createProdServer } from "../server/prod-server.ts"
import { CLIENT_ROUTES } from "../src/lib/clientRoutes.ts"
import { SECURITY_HEADERS } from "../server/security-headers.ts"

const ODD_PATHS: [path: string, status: number, location: string | null][] = [
  ["//", 308, "/"],
  ["/app//?demo=1", 308, "/app?demo=1"],
  ["//app//portfolio", 308, "/app/portfolio"],
  ["/%61pp", 308, "/app"],
  ["//evil.example/x", 404, null],
  ["/%2F%2Fevil.example/x", 404, null],
]
const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"]

export function localBase(target: string): string {
  const url = URL.parse(target)
  if (url?.protocol !== "http:" || !LOOPBACK.includes(url.hostname)) throw new Error("refused, only http://localhost and http://127.0.0.1 are checked")
  return url.origin
}

// Enough for our own index.html: double-quoted attributes, no ">" inside a value.
type Tag = Record<string, string>
const tags = (html: string, name: string): Tag[] =>
  [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "g"))].map((m) => Object.fromEntries([...m[1].matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])))

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// robots.txt rules as crawlers read them: a prefix match, with "*" for any characters and a trailing "$" for the end of the URL.
const blocks = (rule: string, urlPath: string) => {
  const pattern = rule.replace(/\$$/, "").replace(/[\\^$.*+?()[\]{}|]/g, (c) => (c === "*" ? ".*" : `\\${c}`))
  return new RegExp(`^${pattern}${rule.endsWith("$") ? "$" : ""}`).test(urlPath)
}

// Returns one line per failed check; empty means everything passed.
export async function auditSite(target: string): Promise<string[]> {
  const base = localBase(target)
  const failures: string[] = []
  const check = (ok: boolean, message: string) => {
    if (!ok) failures.push(message)
  }
  const get = async (urlPath: string, status: number, type: string) => {
    // urlPath can come from the audited page, so the resolved origin is checked before every request.
    const url = URL.parse(urlPath, base)
    if (url?.origin !== base) {
      check(false, `${urlPath}: refused, not on ${base}`)
      return ""
    }
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) })
    check(res.status === status, `${urlPath}: status ${res.status}, expected ${status}`)
    check(res.headers.get("content-type")?.startsWith(type) ?? false, `${urlPath}: content-type ${res.headers.get("content-type")}, expected ${type}`)
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) check(res.headers.get(name) === value, `${urlPath}: ${name} is missing or different`)
    return await res.text()
  }

  const html = await get("/", 200, "text/html")
  const metas = tags(html, "meta")
  const meta = (key: string) => metas.find((m) => m.name === key || m.property === key)?.content ?? ""
  check(/<title>[^<]+<\/title>/.test(html), "/: no title")
  for (const key of ["description", "og:type", "og:title", "og:description", "og:url", "og:image", "twitter:card"]) check(meta(key) !== "", `/: no ${key}`)

  const canonical = tags(html, "link").find((l) => l.rel === "canonical")?.href ?? ""
  const site = URL.parse(canonical)
  check(site?.protocol === "https:" && site.pathname === "/", "/: canonical is not an absolute https URL of the landing page")
  check(meta("og:url") === canonical, "/: og:url differs from canonical")
  // An absolute https URL on the site's own origin gives its path; anything else gives undefined.
  // The protocol matters: every "data:" URL has the origin "null", so two of them would look like the same site.
  const ownPath = (url: string) => {
    const u = URL.parse(url)
    return u?.protocol === "https:" && u.origin === site?.origin ? u.pathname + u.search : undefined
  }

  const image = ownPath(meta("og:image"))
  if (image === undefined) check(false, "/: og:image is not on the canonical origin")
  else await get(image, 200, "image/")

  const jsonLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1]
  const ld = parseJson(jsonLd ?? "") as { url?: unknown } | null | undefined
  check(ld?.url === canonical, "/: JSON-LD is missing, invalid or has another url")
  check(tags(html, "script").every((s) => s.src || s.type === "application/ld+json"), "/: an inline script, which script-src 'self' would block")

  const robots = await get("/robots.txt", 200, "text/plain")
  const values = (field: string) => [...robots.matchAll(new RegExp(`^${field}:[ \\t]*(\\S+)`, "gim"))].map((m) => m[1])
  check(values("Sitemap").length === 1 && ownPath(values("Sitemap")[0]) === "/sitemap.xml", "/robots.txt: Sitemap is not /sitemap.xml on the canonical origin")
  const disallowed = values("Disallow")
  // The share image, icons, styles and scripts. The console rules must not catch them: "/app" also matches /apple-touch-icon.png.
  const refs = [meta("og:image"), ...tags(html, "link").map((l) => l.href), ...tags(html, "script").map((s) => s.src)].filter(Boolean)
  const used = new Set(refs.map((ref) => ownPath(URL.parse(ref, site?.href)?.href ?? "")))
  for (const urlPath of used) {
    if (urlPath !== undefined) check(!disallowed.some((rule) => blocks(rule, urlPath)), `/robots.txt: blocks ${urlPath}, which the landing page uses`)
  }

  const sitemap = await get("/sitemap.xml", 200, "application/xml")
  const locs = [...sitemap.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1])
  check(locs.includes(canonical), "/sitemap.xml: the canonical URL is not listed")
  for (const loc of locs) {
    const urlPath = ownPath(loc)
    if (urlPath === undefined) {
      check(false, `/sitemap.xml: ${loc} is not on the canonical origin`)
      continue
    }
    check(!disallowed.some((rule) => blocks(rule, urlPath)), `/sitemap.xml: ${loc} is disallowed by robots.txt`)
    await get(urlPath, 200, "text/html")
  }

  // A page that exists answers 200, and one that does not answers 404: never the landing with 200 (a soft 404).
  for (const route of CLIENT_ROUTES) await get(route.replace(/:\w+/g, "x"), 200, "text/html")
  for (const urlPath of ["/not-a-page", "/app/not-a-page"]) await get(urlPath, 404, "text/html")
  for (const urlPath of ["/llms.txt", "/not-a-file.xml"]) await get(urlPath, 404, "")

  // An odd spelling of a page redirects to it, and a path that looks like another host is not redirected at all.
  // Appended to the base: resolved against it, "//evil.example/x" would be a URL on that host.
  for (const [urlPath, status, location] of ODD_PATHS) {
    const res = await fetch(new URL(base + urlPath), { redirect: "manual", signal: AbortSignal.timeout(10_000) })
    const got = res.headers.get("location")
    check(res.status === status && got === location, `${urlPath}: status ${res.status} to ${got}, expected ${status} to ${location}`)
  }

  const health = parseJson(await get("/api/health", 200, "application/json")) as { ok?: unknown; commit?: unknown } | null | undefined
  check(health?.ok === true && typeof health.commit === "string", "/api/health: expected { ok: true, commit }")
  await get("/api/not-a-route", 404, "application/json")
  return failures
}

export async function auditDist(distDir: string): Promise<string[]> {
  if (!existsSync(path.join(distDir, "index.html"))) throw new Error(`no build in ${distDir}, run \`pnpm build\` first`)
  const server = createProdServer({
    distDir,
    env: { MIDBOOK_AUDIT_OFFLINE: "1" },
    fetch: () => Promise.reject(new Error("web-audit is offline")),
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  try {
    return await auditSite(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  } finally {
    server.close()
    server.closeAllConnections()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = process.argv[2]
  try {
    const failures = target ? await auditSite(target) : await auditDist(path.resolve("dist"))
    for (const f of failures) console.error(`FAIL ${f}`)
    console.log(failures.length ? `web-audit: ${failures.length} failed` : "web-audit: all checks passed")
    if (failures.length) process.exitCode = 1
  } catch (e) {
    console.error(`web-audit: ${e instanceof Error ? e.message : "failed"}`)
    process.exitCode = 1
  }
}
