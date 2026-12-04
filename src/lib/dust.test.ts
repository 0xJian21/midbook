import { describe, expect, it } from "vitest"
import { balanceUsd, isSmallBalance, SMALL_USD } from "./dust"

const markets = {
  ETH: { markPx: 3000, funding: 0 },
  HYPE: { markPx: 30, funding: 0 },
}
const bal = (coin: string, total: string) => ({ coin, total, hold: "0" })

describe("balanceUsd", () => {
  it("is the balance itself for USDC and other stablecoins", () => {
    expect(balanceUsd(bal("USDC", "12.5"), markets)).toBe(12.5)
    expect(balanceUsd(bal("USDT0", "0.4"), markets)).toBe(0.4)
  })
  it("is total times the mark, trying the coin and then its underlying (UETH -> ETH)", () => {
    expect(balanceUsd(bal("HYPE", "2"), markets)).toBe(60)
    expect(balanceUsd(bal("UETH", "0.001"), markets)).toBeCloseTo(3, 9)
  })
  it("is null when there is no price", () => {
    expect(balanceUsd(bal("FOO", "1"), markets)).toBeNull()
  })
})

describe("isSmallBalance", () => {
  it("is true only strictly under $1", () => {
    expect(SMALL_USD).toBe(1)
    expect(isSmallBalance(bal("USDC", "0.99"), markets)).toBe(true)
    expect(isSmallBalance(bal("USDC", "1"), markets)).toBe(false)
    expect(isSmallBalance(bal("HYPE", "0.03"), markets)).toBe(true)
    expect(isSmallBalance(bal("HYPE", "0.04"), markets)).toBe(false)
  })
  it("a borrowed (negative) balance is judged by its size", () => {
    expect(isSmallBalance(bal("USDC", "-0.5"), markets)).toBe(true)
    expect(isSmallBalance(bal("USDC", "-5"), markets)).toBe(false)
  })
  it("treats an unpriced balance and a $0 balance as small", () => {
    expect(isSmallBalance(bal("FOO", "5"), markets)).toBe(true)
    expect(isSmallBalance(bal("USDC", "0"), markets)).toBe(true)
    expect(isSmallBalance(bal("HYPE", "0.0166"), markets)).toBe(true)
  })
})
