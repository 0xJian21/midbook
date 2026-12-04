import { describe, expect, it } from "vitest"
import * as client from "./client.ts"

describe("HashScan links", () => {
  it("points at the topic page", () => {
    expect(client.hashscanTopicUrl("0.0.11719294")).toBe("https://hashscan.io/testnet/topic/0.0.11719294")
  })

  it("has no per-message URL helper (those pages 404 in a real browser)", () => {
    expect(Object.keys(client).filter((k) => /message/i.test(k))).toEqual([])
    expect(client.hashscanTopicUrl("0.0.1")).not.toContain("/message/")
  })
})
