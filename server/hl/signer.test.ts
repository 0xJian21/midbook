import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { afterEach, describe, expect, it, vi } from "vitest"
import { L1_DOMAIN, buildOrder, connectionId, signL1 } from "./exchange.ts"
import { demoSigner, demoSignerConfigured } from "./signer.ts"
import { recoverTypedDataAddress, type Hex } from "viem"

const order = buildOrder({ asset: 5, isBuy: true, price: 101, size: 0.14, reduceOnly: false })

afterEach(() => vi.unstubAllEnvs())

describe("demoSigner", () => {
  it("reads the key from env at call time and signs as that account", async () => {
    const signer = demoSigner()
    const key = generatePrivateKey()
    vi.stubEnv("HL_TESTNET_AGENT_KEY", key)
    const signed = await signL1(signer, order, 1)
    const { r, s, v } = signed.signature
    const recovered = await recoverTypedDataAddress({
      domain: L1_DOMAIN,
      types: { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }] },
      primaryType: "Agent",
      message: { source: "b", connectionId: connectionId(order, 1) },
      signature: `${r}${s.slice(2)}${v.toString(16)}` as Hex,
    })
    expect(recovered).toBe(privateKeyToAccount(key).address)
    expect(JSON.stringify(signed)).not.toContain(key.slice(2))
  })

  it("refuses with a fixed code when the key is missing or malformed, never echoing it", async () => {
    vi.stubEnv("HL_TESTNET_AGENT_KEY", "")
    await expect(signL1(demoSigner(), order, 1)).rejects.toThrow(/^signer_unavailable$/)
    const bad = `${generatePrivateKey()}ff`
    vi.stubEnv("HL_TESTNET_AGENT_KEY", bad)
    const err = (await signL1(demoSigner(), order, 1).catch((e: unknown) => e)) as Error
    expect(err.message).toBe("signer_unavailable")
    expect(`${err.message} ${err.stack}`).not.toContain(bad.slice(2, 40))
  })

  it("reads a given server env object at call time, for the production server", async () => {
    const env: Record<string, string | undefined> = {}
    const signer = demoSigner(env)
    expect(demoSignerConfigured(env)).toBe(false)
    await expect(signL1(signer, order, 1)).rejects.toThrow(/^signer_unavailable$/)
    env.HL_TESTNET_AGENT_KEY = generatePrivateKey()
    expect(demoSignerConfigured(env)).toBe(true)
    await expect(signL1(signer, order, 1)).resolves.toBeTruthy()
  })
})
