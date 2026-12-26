import { describe, expect, it } from "vitest"
import { SECURITY_HEADERS } from "../server/security-headers.ts"
import { VERCEL_CONFIG } from "./vercel-config.ts"

type Route = { src?: string; dest?: string; status?: number; handle?: string; headers?: Record<string, string>; continue?: boolean }

// Vercel's order: the first matching route that does not continue ends the search; "filesystem" ends it when a static
// file has that path. `src` ignores case. "/" is served by index.html.
const FILES = ["/", "/index.html", "/shell.html", "/robots.txt", "/sitemap.xml", "/assets/index-abc.js"]
function serve(urlPath: string): { file?: string; location?: string; status: number } {
  for (const r of VERCEL_CONFIG.routes as Route[]) {
    if (r.handle === "filesystem") {
      if (FILES.includes(urlPath)) return { file: urlPath, status: 200 }
      continue
    }
    const match = new RegExp(r.src!, "i").exec(urlPath)
    if (!match || r.continue) continue
    if (r.headers?.Location) return { location: r.headers.Location.replace("$1", () => match[1]), status: r.status! }
    return { file: r.dest!, status: r.status ?? 200 }
  }
  throw new Error(`no route for ${urlPath}`)
}

describe("Vercel routes", () => {
  it("add the prod security headers to every path before any route ends the match", () => {
    for (const path of ["/", "/app/portfolio", "/assets/index-abc.js", "/favicon.svg", "/api/health"]) {
      const routes = VERCEL_CONFIG.routes as Route[]
      const first = routes.findIndex((r) => r.src !== undefined && new RegExp(r.src).test(path))
      expect(routes[first].headers, path).toEqual(SECURITY_HEADERS)
      expect(routes[first].continue, path).toBe(true)
    }
  })

  it("serve static files and send every /api path to the function", () => {
    for (const path of ["/", "/robots.txt", "/sitemap.xml", "/assets/index-abc.js"]) expect(serve(path), path).toEqual({ file: path, status: 200 })
    for (const path of ["/api", "/api/health", "/api/nope"]) expect(serve(path), path).toEqual({ file: "/api", status: 200 })
  })

  it("serve the shell for client routes, and with status 404 for anything else", () => {
    for (const path of ["/intro", "/slides", "/app", "/app/", "/App", "/app/c/abc-123", "/app/portfolio", "/app/portfolio/", "/app/lp", "/app/plugins", "/app/strategies", "/app/prediction", "/app/settings"]) {
      expect(serve(path), path).toEqual({ file: "/shell.html", status: 200 })
    }
    for (const path of ["/nope", "/app/nope", "/app/c", "/app/c/a/b", "/application", "/x/app", "/llms.txt", "/feed.xml", "/assets/missing.js", "/index.html", "/shell.html"]) {
      expect(serve(path), path).toEqual({ file: "/shell.html", status: 404 })
    }
  })

  it("redirect a client route with repeated slashes to its usual spelling, and nothing to another host", () => {
    for (const [path, location] of [["//", "/"], ["/app//", "/app"], ["//app", "/app"], ["//app///portfolio//", "/app/portfolio"], ["/app//c/abc-123", "/app/c/abc-123"]]) {
      expect(serve(path), path).toEqual({ location, status: 308 })
    }
    for (const path of ["//evil.example/x", "//evil.example", "///evil.example//app", "/%2F%2Fevil.example/app", "/app/c///evil.example/x", "/nope//", "/%61pp"]) {
      expect(serve(path), path).toEqual({ file: "/shell.html", status: 404 })
    }
  })
})
