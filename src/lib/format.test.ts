import { describe, expect, it } from "vitest"
import { dash, pct, shortAddress, signed, signedUsd, size, snapPct, snapUsd, unsignedPct } from "./format"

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
  it("snapUsd uses a real minus and no sign on zero", () => {
    expect(snapUsd(-15.4)).toBe("−$15.40")
    expect(snapUsd(212)).toBe("+$212.00")
    expect(snapUsd(-0.001)).toBe("$0.00")
    expect(snapUsd(0)).toBe("$0.00")
    expect(snapUsd(-1234.5)).toBe("−$1,234.50")
  })
  it("snapPct uses a real minus and no sign on zero", () => {
    expect(snapPct(-3.5)).toBe("−3.50%")
    expect(snapPct(12.345)).toBe("+12.35%")
    expect(snapPct(-0.001)).toBe("0.00%")
  })
})

describe("shortAddress", () => {
  it("keeps 0x, the first 4 and the last 4 hex characters", () => {
    expect(shortAddress("0x" + "1".repeat(40))).toBe("0x1111…1111")
    expect(shortAddress("0xAbCd" + "0".repeat(32) + "1234")).toBe("0xAbCd…1234")
  })
})
