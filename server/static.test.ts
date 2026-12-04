import { tmpdir } from "node:os"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { createStaticHandler } from "./static.ts"

describe("createStaticHandler", () => {
  it("does not reject unhandled when dist is missing and never requested", async () => {
    const unhandled: unknown[] = []
    const onUnhandled = (e: unknown) => unhandled.push(e)
    process.on("unhandledRejection", onUnhandled)
    try {
      createStaticHandler(path.join(tmpdir(), "midbook-dist-missing-" + Date.now()))
      await new Promise((r) => setTimeout(r, 50))
    } finally {
      process.off("unhandledRejection", onUnhandled)
    }
    expect(unhandled).toEqual([])
  })
})
