// Read-only ENS identity over the shared keyless Ethereum RPC (server/eth.ts). No wallet, no signing.
// Uses the ENS Universal Resolver (ENSIP-23 proxy, mainnet) for the primary name (ENSIP-19 reverse, coin type 60),
// then a forward check: a name is only shown if it still resolves to the same address.
import { keccak_256 } from "@noble/hashes/sha3.js"
import { DEFAULT_ETH_RPC_URL, ethCall } from "../eth.ts"

// Mainnet UpgradableUniversalResolverProxy, from https://docs.ens.domains/learn/deployments
export const UNIVERSAL_RESOLVER = "0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe"
const ETH_COIN_TYPE = 60n

const enc = new TextEncoder()
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")
const unhex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))
const selector = (sig: string) => hex(keccak_256(enc.encode(sig))).slice(0, 8)
const word = (n: bigint | number) => BigInt(n).toString(16).padStart(64, "0")
const bytesTail = (b: Uint8Array) => word(b.length) + hex(b).padEnd(Math.ceil(b.length / 32) * 64, "0")

const SEL = {
  reverse: selector("reverse(bytes,uint256)"),
  resolve: selector("resolve(bytes,bytes)"),
  addr: selector("addr(bytes32)"),
  text: selector("text(bytes32,string)"),
}

// A valid-looking name only: lowercase, dotted, no whitespace or control characters. Anything else is not shown.
export const isDisplayableName = (s: string) => s.length > 2 && s.length <= 255 && s.includes(".") && s === s.toLowerCase() && /^[^\s\p{Cc}]+$/u.test(s) && s.split(".").every((l) => l.length > 0 && enc.encode(l).length <= 63)

export function namehash(name: string): Uint8Array {
  let node = new Uint8Array(32)
  for (const label of name === "" ? [] : name.split(".").reverse()) {
    node = keccak_256(Uint8Array.from([...node, ...keccak_256(enc.encode(label))]))
  }
  return node
}

export function dnsEncode(name: string): Uint8Array {
  const out: number[] = []
  for (const label of name.split(".")) out.push(enc.encode(label).length, ...enc.encode(label))
  return Uint8Array.from([...out, 0])
}

// ABI: f(bytes a, <word|bytes> b) with a first (head: offset a, then b).
export function encodeReverse(address: string): string {
  const a = unhex(address.slice(2).toLowerCase())
  return "0x" + SEL.reverse + word(64) + word(ETH_COIN_TYPE) + bytesTail(a)
}

export function encodeResolve(name: string, data: Uint8Array): string {
  const n = bytesTail(dnsEncode(name))
  return "0x" + SEL.resolve + word(64) + word(64 + n.length / 2) + n + bytesTail(data)
}

export const encodeAddr = (name: string) => encodeResolve(name, unhex(SEL.addr + hex(namehash(name))))

export function encodeText(name: string, key: string): Uint8Array {
  const k = bytesTail(enc.encode(key))
  return unhex(SEL.text + hex(namehash(name)) + word(64) + k)
}

// Reads the dynamic value at the head slot `slot` of an ABI-encoded return value. Null when malformed.
function readBytes(result: unknown, slot: number): Uint8Array | null {
  if (typeof result !== "string" || !/^0x([0-9a-f]{2})*$/i.test(result)) return null
  const b = unhex(result.slice(2))
  const num = (at: number) => (at + 32 <= b.length ? Number(BigInt("0x" + hex(b.slice(at, at + 32)))) : NaN)
  const off = num(slot * 32)
  const len = num(off)
  if (!Number.isSafeInteger(off) || !Number.isSafeInteger(len) || off + 32 + len > b.length) return null
  return b.slice(off + 32, off + 32 + len)
}

const utf8 = new TextDecoder("utf-8", { fatal: true })
function readString(result: unknown, slot: number): string | null {
  const b = readBytes(result, slot)
  if (!b) return null
  try {
    return utf8.decode(b)
  } catch {
    return null
  }
}

// resolve() returns (bytes result, address resolver); an addr(bytes32) result is one 32-byte word.
function readAddress(result: unknown): string | null {
  const b = readBytes(result, 0)
  if (!b || b.length !== 32) return null
  const a = hex(b.slice(12))
  return /^0+$/.test(a) ? null : "0x" + a
}

// Only https avatar URLs are shown. ipfs://, data: and NFT (eip155:) records are treated as no avatar.
export const safeAvatarUrl = (s: string | null): string | null => {
  if (!s) return null
  try {
    const u = new URL(s)
    return u.protocol === "https:" && !u.username && !u.password ? u.href : null
  } catch {
    return null
  }
}

type Deps = { fetch: typeof fetch; rpcUrl?: string }
export type Identity = { name: string; avatar: string | null }
// failed: the RPC could not answer. none: no (verified) primary name. Both show the short address.
export type IdentityResult = { ok: true; identity: Identity | null } | { ok: false }

// The text() answer is an ABI string wrapped in resolve()'s bytes result.
function readText(result: unknown): string | null {
  const inner = readBytes(result, 0)
  return inner ? readString("0x" + hex(inner), 0) : null
}

async function forward(name: string, deps: Deps): Promise<string | null> {
  const r = await ethCall(UNIVERSAL_RESOLVER, encodeAddr(name), deps)
  return r.ok ? readAddress(r.result) : null
}

async function avatarOf(name: string, deps: Deps): Promise<string | null> {
  const r = await ethCall(UNIVERSAL_RESOLVER, encodeResolve(name, encodeText(name, "avatar")), deps)
  return r.ok ? safeAvatarUrl(readText(r.result)) : null
}

// Primary name for an address. A reverted call means no primary name; a transport failure means failed.
export async function resolveIdentity(address: string, deps: Deps): Promise<IdentityResult> {
  const rev = await ethCall(UNIVERSAL_RESOLVER, encodeReverse(address), deps)
  if (!rev.ok) return rev.reverted ? { ok: true, identity: null } : { ok: false }
  const name = readString(rev.result, 0)
  if (!name || !isDisplayableName(name)) return { ok: true, identity: null }
  // Forward check: never show a reverse name the owner of that name has not pointed back at this address.
  const fwd = await forward(name, deps)
  if (fwd?.toLowerCase() !== address.toLowerCase()) return { ok: true, identity: null }
  return { ok: true, identity: { name, avatar: await avatarOf(name, deps) } }
}

// The agent's own ENS (MIDBOOK_AGENT_ENS, a name only). Shown only when it resolves to an address; else "Midbook".
export async function resolveName(name: string, deps: Deps): Promise<IdentityResult> {
  if (!isDisplayableName(name)) return { ok: true, identity: null }
  const r = await ethCall(UNIVERSAL_RESOLVER, encodeAddr(name), deps)
  if (!r.ok) return r.reverted ? { ok: true, identity: null } : { ok: false }
  if (!readAddress(r.result)) return { ok: true, identity: null }
  return { ok: true, identity: { name, avatar: await avatarOf(name, deps) } }
}

// The address a name points to, for adding "name.eth" to a portfolio cluster. A reverted call or no address is none.
export async function resolveAddress(name: string, deps: Deps): Promise<{ ok: true; address: string | null } | { ok: false }> {
  if (!isDisplayableName(name)) return { ok: true, address: null }
  const r = await ethCall(UNIVERSAL_RESOLVER, encodeAddr(name), deps)
  if (!r.ok) return r.reverted ? { ok: true, address: null } : { ok: false }
  return { ok: true, address: readAddress(r.result) }
}

export const AGENT_LABEL = "Midbook"

// The agent's text records (v4 Track 7), read with the name. Short, plain values only; anything else is dropped.
export const AGENT_RECORDS = ["description", "url", "hedera-topic", "permissions"] as const
export type AgentRecords = Partial<Record<(typeof AGENT_RECORDS)[number], string>>
export const SEPOLIA_RPC_URL = "https://ethereum-sepolia-rpc.publicnode.com"

async function textOf(name: string, key: string, deps: Deps): Promise<string | null> {
  const r = await ethCall(UNIVERSAL_RESOLVER, encodeResolve(name, encodeText(name, key)), deps)
  const v = r.ok ? readText(r.result) : null
  return v && v.length <= 200 && /^[^\p{Cc}]+$/u.test(v) ? v : null
}

export type AgentEns = Identity & { network: "mainnet" | "sepolia"; records: AgentRecords; address: string | null }

// What the console and Telegram call for the agent's identity. MIDBOOK_AGENT_ENS_CHAIN=sepolia reads the name on
// Sepolia (the testnet subname), over MIDBOOK_SEPOLIA_RPC_URL or the keyless public default.
export async function agentIdentity(
  env: { MIDBOOK_AGENT_ENS?: string; MIDBOOK_ETH_RPC_URL?: string; MIDBOOK_AGENT_ENS_CHAIN?: string; MIDBOOK_SEPOLIA_RPC_URL?: string },
  deps: { fetch: typeof fetch },
): Promise<{ label: string; ens: AgentEns | null }> {
  const name = env.MIDBOOK_AGENT_ENS?.trim().toLowerCase()
  if (!name) return { label: AGENT_LABEL, ens: null }
  const network = env.MIDBOOK_AGENT_ENS_CHAIN?.trim().toLowerCase() === "sepolia" ? "sepolia" : "mainnet"
  const rpc = { fetch: deps.fetch, rpcUrl: network === "sepolia" ? env.MIDBOOK_SEPOLIA_RPC_URL || SEPOLIA_RPC_URL : env.MIDBOOK_ETH_RPC_URL || DEFAULT_ETH_RPC_URL }
  const r = await resolveName(name, rpc)
  if (!r.ok || !r.identity) return { label: AGENT_LABEL, ens: null }
  const [values, resolved] = await Promise.all([Promise.all(AGENT_RECORDS.map((k) => textOf(name, k, rpc))), resolveAddress(name, rpc)])
  const records: AgentRecords = Object.fromEntries(AGENT_RECORDS.flatMap((k, i) => (values[i] ? [[k, values[i]]] : [])))
  return { label: AGENT_LABEL, ens: { ...r.identity, network, records, address: resolved.ok ? resolved.address : null } }
}
