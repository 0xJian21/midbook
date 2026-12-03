import { describe, expect, it } from "vitest"
import { dash, pct, signed, signedUsd, size, unsignedPct } from "./format"

describe("format", () => {
  it("unsignedPct never has a leading +", () => {
    expect(unsignedPct(25)).toBe("25.00%")
    expect(unsignedPct(0.00014)).toBe("0.00%")
    expect(unsignedPct(0.00125, 5)).toBe("0.00125%")
    expect(pct(25)).toBe("+25.00%")
  })
  it("pct rounds first so a tiny negative never shows -0.00%", () => {
    expect(pct(-0.00014)).toBe("0.00%")
    expect(pct(76.236)).toBe("+76.24%")
    expect(pct(-3.5)).toBe("-3.50%")
    expect(pct(0.00125, 5)).toBe("+0.00125%")
  })
  it("signed, signedUsd, size and dash", () => {
    expect(signed(1)).toBe("+")
    expect(signed(-1)).toBe("")
    expect(signedUsd(12.5)).toBe("+$12.50")
    expect(signedUsd(-3.2)).toBe("-$3.20")
    expect(size(54146.666839)).toBe("54,146.666839")
    expect(size(1.00000004)).toBe("1")
    expect(dash).toBe("—")
  })
})
