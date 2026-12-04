import { recoverTypedDataAddress, type Hex } from "viem"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { describe, expect, it, vi } from "vitest"
import {
  HL_TESTNET_API,
  HlError,
  L1_DOMAIN,
  assertAllowedAction,
  assertTestnetSigningContext,
  buildCancel,
  buildOrder,
  connectionId,
  marketableOrder,
  msgpack,
  postExchange,
  readOrderOutcome,
  roundPrice,
  signL1,
  toWire,
  type L1Action,
} from "./exchange.ts"

const TESTNET_EXCHANGE = "https://api.hyperliquid-testnet.xyz/exchange"

// Official Python SDK test_phantom_agent_creation_matches_production (see the M7 spike FINDINGS.md).
const PROD_ACTION = {
  type: "order",
  orders: [{ a: 4, b: true, p: "1670.1", s: "0.0147", r: false, t: { limit: { tif: "Ioc" } } }],
  grouping: "na",
} as L1Action
const PROD_NONCE = 1677777606040
const PROD_CONNECTION_ID = "0x0fcbeda5ae3c4950a548021552a4fea2226858c4453571bf3f24ba017eac2908"
const PROD_MSGPACK =
  "83a474797065a56f72646572a66f72646572739186a16104a162c3a170a6313637302e31a173a6302e30313437a172c2a17481a56c696d697481a3746966a3496f63a867726f7570696e67a26e61"

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex")

describe("hashing", () => {
  it("encodes msgpack exactly like the official Python SDK", () => {
    expect(hex(msgpack(PROD_ACTION))).toBe(PROD_MSGPACK)
  })

  it("matches the official production connectionId vector", () => {
    expect(connectionId(PROD_ACTION, PROD_NONCE)).toBe(PROD_CONNECTION_ID)
  })

  it("encodes large uints (order ids) as uint64", () => {
    expect(hex(msgpack(66441893922))).toBe("cf0000000f783ed822")
    expect(hex(msgpack(200))).toBe("ccc8")
    expect(hex(msgpack(70000))).toBe("ce00011170")
  })
})

describe("testnet hard-block", () => {
  const ok = { url: TESTNET_EXCHANGE, source: "b", domain: { name: "Exchange", chainId: 1337 } }

  it("passes only the pinned testnet URL, source b and the Exchange/1337 domain", () => {
    expect(() => assertTestnetSigningContext(ok)).not.toThrow()
    expect(HL_TESTNET_API).toBe("https://api.hyperliquid-testnet.xyz")
    expect(L1_DOMAIN).toMatchObject({ name: "Exchange", chainId: 1337 })
  })

  it.each([
    ["mainnet URL", { ...ok, url: "https://api.hyperliquid.xyz/exchange" }],
    ["mainnet info URL", { ...ok, url: "https://api.hyperliquid.xyz/info" }],
    ["lookalike URL", { ...ok, url: "https://api.hyperliquid-testnet.xyz.evil/exchange" }],
    ["source a", { ...ok, source: "a" }],
    ["wrong chainId", { ...ok, domain: { name: "Exchange", chainId: 42161 } }],
    ["wrong domain name", { ...ok, domain: { name: "HyperliquidSignTransaction", chainId: 1337 } }],
  ])("refuses a %s", (_, ctx) => {
    expect(() => assertTestnetSigningContext(ctx)).toThrow(/mainnet_blocked/)
  })
})

const order = () => buildOrder({ asset: 5, isBuy: false, price: 98.5, size: 0.15, reduceOnly: false })

describe("action allowlist", () => {
  it("builds one IOC order and one cancel in wire order", () => {
    expect(order()).toEqual({
      type: "order",
      orders: [{ a: 5, b: false, p: "98.5", s: "0.15", r: false, t: { limit: { tif: "Ioc" } } }],
      grouping: "na",
    })
    expect(Object.keys(order().orders[0])).toEqual(["a", "b", "p", "s", "r", "t"])
    expect(buildCancel(5, 66441893922)).toEqual({ type: "cancel", cancels: [{ a: 5, o: 66441893922 }] })
  })

  // One per category of action that must never be built, signed or posted.
  const FORBIDDEN: [string, unknown][] = [
    ["usdSend", { type: "usdSend", hyperliquidChain: "Testnet", destination: "0x0", amount: "1", time: 1 }],
    ["spotSend", { type: "spotSend", destination: "0x0", token: "USDC", amount: "1", time: 1 }],
    ["withdraw3", { type: "withdraw3", destination: "0x0", amount: "1", time: 1 }],
    ["usdClassTransfer", { type: "usdClassTransfer", amount: "1", toPerp: true, nonce: 1 }],
    ["sendAsset", { type: "sendAsset", destination: "0x0", token: "USDC", amount: "1" }],
    ["vaultTransfer", { type: "vaultTransfer", vaultAddress: "0x0", isDeposit: false, usd: 1 }],
    ["subAccountTransfer", { type: "subAccountTransfer", subAccountUser: "0x0", isDeposit: false, usd: 1 }],
    ["createSubAccount", { type: "createSubAccount", name: "x" }],
    ["approveAgent", { type: "approveAgent", agentAddress: "0x0", agentName: "", nonce: 1 }],
    ["approveBuilderFee", { type: "approveBuilderFee", maxFeeRate: "1%", builder: "0x0", nonce: 1 }],
    ["updateLeverage", { type: "updateLeverage", asset: 5, isCross: true, leverage: 50 }],
    ["scheduleCancel", { type: "scheduleCancel", time: 1 }],
    ["batchModify", { type: "batchModify", modifies: [] }],
    ["order with a builder fee", { ...order(), builder: { b: "0x0", f: 10 } }],
    ["order with a cloid", { ...order(), orders: [{ ...order().orders[0], c: "0x01" }] }],
    ["two orders", { ...order(), orders: [order().orders[0], order().orders[0]] }],
    ["a GTC order", { ...order(), orders: [{ ...order().orders[0], t: { limit: { tif: "Gtc" } } }] }],
    ["a trigger order", { ...order(), orders: [{ ...order().orders[0], t: { trigger: { isMarket: true } } }] }],
    ["a spot order", { ...order(), orders: [{ ...order().orders[0], a: 10000 }] }],
    ["a zero size", { ...order(), orders: [{ ...order().orders[0], s: "0" }] }],
    ["a non-canonical price", { ...order(), orders: [{ ...order().orders[0], p: "98.50" }] }],
    ["two cancels", { type: "cancel", cancels: [{ a: 1, o: 1 }, { a: 1, o: 2 }] }],
    ["not an object", "order"],
  ]

  it.each(FORBIDDEN)("refuses %s in the builder guard", (_, action) => {
    expect(() => assertAllowedAction(action)).toThrow(/action_not_allowed/)
  })

  it.each(FORBIDDEN)("refuses %s in the signer and the poster without signing or fetching", async (_, action) => {
    const signer = { signTypedData: vi.fn(async () => "0x" as Hex) }
    const fetchMock = vi.fn()
    await expect(signL1(signer, action as L1Action, 1)).rejects.toThrow(/action_not_allowed/)
    await expect(
      postExchange({ action: action as L1Action, nonce: 1, signature: { r: "0x1", s: "0x2", v: 27 } }, fetchMock as unknown as typeof fetch),
    ).rejects.toThrow(/action_not_allowed/)
    expect(signer.signTypedData).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe("signing", () => {
  it("signs the testnet Agent message so the signer address is recovered", async () => {
    const account = privateKeyToAccount(generatePrivateKey())
    const action = order()
    const signed = await signL1(account, action, 1796334256820)
    const sig = `${signed.signature.r}${signed.signature.s.slice(2)}${signed.signature.v.toString(16)}` as Hex
    const recovered = await recoverTypedDataAddress({
      domain: L1_DOMAIN,
      types: { Agent: [{ name: "source", type: "string" }, { name: "connectionId", type: "bytes32" }] },
      primaryType: "Agent",
      message: { source: "b", connectionId: connectionId(action, 1796334256820) },
      signature: sig,
    })
    expect(recovered).toBe(account.address)
    expect([27, 28]).toContain(signed.signature.v)
  })

  it("never passes a signer error on", async () => {
    const key = generatePrivateKey()
    const signer = {
      signTypedData: async () => {
        throw new Error(`bad key ${key}`)
      },
    }
    const err = await signL1(signer, order(), 1).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HlError)
    expect(String((err as Error).message)).toBe("sign_failed")
    expect(JSON.stringify(err)).not.toContain(key.slice(2))
  })

  it("posts only to the pinned testnet /exchange", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ status: "ok" })))
    await postExchange({ action: order(), nonce: 1, signature: { r: "0x1", s: "0x2", v: 27 } }, fetchMock as unknown as typeof fetch)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect((fetchMock.mock.calls[0] as unknown[])[0]).toBe(TESTNET_EXCHANGE)
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)
    expect(Object.keys(body)).toEqual(["action", "nonce", "signature"])
  })
})

describe("price and size rules", () => {
  it("rounds prices to 5 significant figures and 6 - szDecimals decimals", () => {
    expect(roundPrice(1670.123, 4)).toBe(1670.1)
    expect(roundPrice(0.0123456, 0)).toBe(0.012346)
    expect(roundPrice(0.0123456, 2)).toBe(0.0123)
    expect(roundPrice(98765.4, 5)).toBe(98765)
  })

  it("makes a marketable IOC: mid +/- 1%, size rounded down, worst case within the notional", () => {
    const buy = marketableOrder(100, true, 15, 2)
    expect(buy.price).toBe(101)
    expect(buy.size).toBe(0.14)
    expect(buy.worstCaseUsd).toBeLessThanOrEqual(15)
    const sell = marketableOrder(100, false, 15, 2)
    expect(sell.price).toBe(99)
    expect(sell.size).toBe(0.15)
    expect(marketableOrder(100000, true, 15, 4).size).toBe(0.0001)
    expect(marketableOrder(100000, true, 1, 4).size).toBe(0)
  })

  it("bounds a sell's notional by the mid, since an IOC sell can fill above its limit", () => {
    const sell = marketableOrder(100, false, 500, 2)
    expect(sell.price).toBe(99)
    expect(sell.size).toBe(5)
    expect(sell.size * 100).toBeLessThanOrEqual(500)
    expect(sell.worstCaseUsd).toBe(500)
  })

  it("keeps the worst case free of float noise, so an exact fit is not refused", () => {
    const buy = marketableOrder(231.33864859619362, true, 186.92, 2)
    expect([buy.price, buy.size]).toEqual([233.65, 0.8])
    expect(buy.worstCaseUsd).toBe(186.92)
  })

  it("writes canonical decimals", () => {
    expect(toWire(0.15)).toBe("0.15")
    expect(toWire(101)).toBe("101")
    expect(toWire(0.0000001)).toBe("0.0000001")
  })
})

describe("readOrderOutcome", () => {
  const reply = (status: unknown) => ({ status: "ok", response: { type: "order", data: { statuses: [status] } } })

  it("reads filled and resting", () => {
    expect(readOrderOutcome(reply({ filled: { totalSz: "0.15", avgPx: "99.2", oid: 123 } }))).toEqual({
      status: "filled",
      orderId: 123,
      filledSize: "0.15",
      avgPrice: "99.2",
    })
    expect(readOrderOutcome(reply({ resting: { oid: 9 } }))).toEqual({ status: "resting", orderId: 9 })
  })

  it("maps exchange errors to fixed codes and never echoes their text", () => {
    const addr = "0x82c6aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa6fc9"
    expect(readOrderOutcome(reply({ error: "Order could not immediately match against any resting orders." }))).toEqual({
      status: "error",
      error: "no_match",
    })
    expect(readOrderOutcome(reply({ error: "Insufficient margin to place order." }))).toEqual({ status: "error", error: "insufficient_margin" })
    const r = readOrderOutcome({ status: "err", response: `User or API Wallet ${addr} does not exist.` })
    expect(r).toEqual({ status: "error", error: "exchange_rejected" })
    expect(JSON.stringify(r)).not.toContain(addr)
  })
})
