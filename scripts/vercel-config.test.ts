import { describe, expect, it } from "vitest"
import { SECURITY_HEADERS } from "../server/security-headers.ts"
import { VERCEL_CONFIG } from "./vercel-config.ts"

type Route = { src?: string; headers?: Record<string, string>; continue?: boolean }

describe("Vercel routes", () => {
  it("add the prod security headers to every path before any route ends the match", () => {
    for (const path of ["/", "/app/portfolio", "/assets/index-abc.js", "/favicon.svg", "/api/health"]) {
      const routes = VERCEL_CONFIG.routes as Route[]
      const first = routes.findIndex((r) => r.src !== undefined && new RegExp(r.src).test(path))
      expect(routes[first].headers, path).toEqual(SECURITY_HEADERS)
      expect(routes[first].continue, path).toBe(true)
    }
  })
})
