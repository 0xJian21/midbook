import { describe, expect, it } from "vitest"
import { CHATS_KEY, chatsKeyFor, parseWalletSession, signInMessage } from "./walletSession"

const A = "0x" + "aB".repeat(20)

describe("wallet session", () => {
  it("keeps chats per wallet, lowercased, and demo mode on the original key", () => {
    expect(chatsKeyFor(null)).toBe(CHATS_KEY)
    expect(chatsKeyFor(A)).toBe(`${CHATS_KEY}:${A.toLowerCase()}`)
  })

  it("reads only a well-formed stored session", () => {
    expect(parseWalletSession(JSON.stringify({ address: A, signedAt: 1 }))).toEqual({ address: A, signedAt: 1 })
    for (const bad of [null, "{nope", "null", JSON.stringify({ address: "0x12", signedAt: 1 }), JSON.stringify({ address: A })]) {
      expect(parseWalletSession(bad)).toBeNull()
    }
  })

  it("signs a plain message that names the address, the nonce and that it moves nothing", () => {
    const m = signInMessage(A, "abc123", "2026-12-05T00:00:00.000Z", "https://midbook.test")
    expect(m).toContain(A)
    expect(m).toContain("Nonce: abc123")
    expect(m).toContain("sends no transaction")
    expect(m.startsWith("https://midbook.test wants you to sign in")).toBe(true)
  })
})
