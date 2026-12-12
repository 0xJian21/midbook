import { describe, expect, it, vi } from "vitest"
import { inflight } from "./inflight.ts"

describe("inflight", () => {
  it("shares one run between concurrent callers of a key, and runs again once it settles", async () => {
    const pending = new Map<string, Promise<number>>()
    let release!: (n: number) => void
    const run = vi.fn(() => new Promise<number>((r) => (release = r)))
    const [a, b] = [inflight(pending, "k", run), inflight(pending, "k", run)]
    expect(run).toHaveBeenCalledTimes(1)
    release(7)
    expect(await Promise.all([a, b])).toEqual([7, 7])
    const next = inflight(pending, "k", async () => 8)
    expect(await next).toBe(8)
  })

  it("keeps different keys apart", async () => {
    const pending = new Map<string, Promise<string>>()
    const run = vi.fn(async () => "x")
    await Promise.all([inflight(pending, "a", run), inflight(pending, "b", run)])
    expect(run).toHaveBeenCalledTimes(2)
  })

  it("shares a failure, then lets the next caller retry", async () => {
    const pending = new Map<string, Promise<number>>()
    const failing = vi.fn(async () => {
      throw new Error("boom")
    })
    const results = await Promise.allSettled([inflight(pending, "k", failing), inflight(pending, "k", failing)])
    expect(results.map((r) => r.status)).toEqual(["rejected", "rejected"])
    expect(failing).toHaveBeenCalledTimes(1)
    expect(await inflight(pending, "k", async () => 1)).toBe(1)
  })
})
