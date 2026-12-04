import { describe, expect, it } from "vitest"
import { buildGroupEvent } from "./hcs-post.ts"

const ADDRESS = "0x1111111111111111111111111111111111111111"

describe("buildGroupEvent", () => {
  it("builds a group_detected event from flags", () => {
    expect(
      buildGroupEvent(["--address", ADDRESS, "--underlying", "HYPE", "--spot", "1000.5", "--perp", "990"]),
    ).toEqual({
      type: "group_detected",
      address: ADDRESS,
      underlying: "HYPE",
      spotNotionalUsd: 1000.5,
      perpShortNotionalUsd: 990,
    })
  })

  it("requires all four flags", () => {
    expect(() => buildGroupEvent(["--address", ADDRESS])).toThrow("usage:")
  })

  it("rejects a non-numeric amount", () => {
    expect(() =>
      buildGroupEvent(["--address", ADDRESS, "--underlying", "HYPE", "--spot", "abc", "--perp", "1"]),
    ).toThrow("usage:")
  })
})
