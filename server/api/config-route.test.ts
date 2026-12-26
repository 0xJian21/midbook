import { describe, expect, it } from "vitest"
import { publicConfig } from "./config-route.ts"

describe("publicConfig", () => {
  it("returns the trimmed Privy app id and nothing else from the env", () => {
    const env = { PRIVY_APP_ID: " cm0abcd1234efgh ", PRIVY_APP_SECRET: "sentinel-secret-value", OPENROUTER_API_KEY: "sentinel-secret-value" }
    expect(publicConfig(env)).toEqual({ ok: true, privyAppId: "cm0abcd1234efgh" })
  })

  it("returns null for an unset or malformed id", () => {
    for (const id of [undefined, "", "   ", "short", "x".repeat(65), "has spaces in it", "<script>alert(1)"]) {
      expect(publicConfig({ PRIVY_APP_ID: id }), String(id)).toEqual({ ok: true, privyAppId: null })
    }
  })
})
