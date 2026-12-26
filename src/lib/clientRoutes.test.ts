import { describe, expect, it } from "vitest"
import { canonicalClientRoute, CLIENT_ROUTES, isClientRoute } from "./clientRoutes"

describe("canonicalClientRoute", () => {
  it("finds every client route behind repeated slashes and percent-encoded letters", () => {
    const encode = (s: string) => s.replace(/[a-z]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)
    for (const route of CLIENT_ROUTES.map((r) => r.replace(":id", "x"))) {
      expect(isClientRoute(route), route).toBe(true)
      for (const odd of [`/${route}//`, route.replaceAll("/", "///"), encode(route)]) expect(canonicalClientRoute(odd), odd).toBe(route)
    }
  })

  it("is null for a path that names no client route", () => {
    for (const path of ["//evil.example/x", "/%2F%2Fevil.example", "/%2Fapp", "/app%2Fportfolio", "/%5C%5Cevil.example", "/nope//", "/app//nope", "/app/c//"]) {
      expect(canonicalClientRoute(path), path).toBeNull()
    }
  })
})
