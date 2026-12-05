// Client side of the Plugins page: the GET /api/connectors shape (the server builds it from env presence
// only) and each connector's "Test", a real call through an existing endpoint.
import type { AuditResponse } from "./audit/client.ts"
import { fetchEnsIdentity } from "./ens.ts"
import { formatUsd } from "./hedge.ts"
import { fetchMid } from "./hyperliquid.ts"
import { fetchQuote } from "./quote.ts"
import { fetchTrending, headlineOdds, TrendingError } from "./signals/polymarket.ts"
import { probability } from "./signals/suggest.ts"
import { SIGNAL_UNDERLYINGS } from "./signals/types.ts"
import { fetchFeed } from "./signals/news.ts"

export type ConnectorStatus = "live" | "read_only" | "testnet" | "configured" | "not_configured" | "coming_soon"
export type CapabilityKind = "read" | "quote" | "resolve" | "audit" | "execute" | "tools" | "paywall" | "alerts" | "explain"
export type Capability = { kind: CapabilityKind; label: string; status: ConnectorStatus }
export type Connector = {
  id: string
  name: string
  summary: string
  status: ConnectorStatus
  capabilities: Capability[]
  note: string
}
export type ConnectorsResponse = { connectors: Connector[]; offline: boolean }

export const STATUS_WORD: Record<ConnectorStatus, string> = {
  live: "Live",
  read_only: "Read-only",
  testnet: "Testnet",
  configured: "Configured",
  not_configured: "Not configured",
  coming_soon: "Coming soon",
}

const STATUSES = new Set(Object.keys(STATUS_WORD))
const isConnector = (c: unknown): c is Connector => {
  const x = c as Connector
  return (
    typeof x?.id === "string" &&
    typeof x.name === "string" &&
    typeof x.summary === "string" &&
    typeof x.note === "string" &&
    STATUSES.has(x.status) &&
    Array.isArray(x.capabilities) &&
    x.capabilities.every((k) => typeof k?.label === "string" && STATUSES.has(k.status))
  )
}

// Never invents a status: a reply that is not well-formed is an error, not a guess.
export async function fetchConnectors(doFetch: typeof fetch = fetch): Promise<ConnectorsResponse> {
  const res = await doFetch("/api/connectors")
  if (!res.ok) throw new Error(`The server answered HTTP ${res.status}`)
  const j = (await res.json()) as Partial<ConnectorsResponse>
  if (!Array.isArray(j.connectors) || !j.connectors.every(isConnector)) throw new Error("The server sent an unreadable connector list")
  return { connectors: j.connectors, offline: j.offline === true }
}

export type TestResult = { ok: boolean; text: string }

// vitalik.eth's address: a well-known reverse record, so the ENS test has a fixed expected answer.
export const ENS_TEST_ADDRESS = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"

const TESTS: Record<string, (doFetch: typeof fetch, signal: AbortSignal) => Promise<TestResult>> = {
  async hyperliquid(_doFetch, signal) {
    return { ok: true, text: `ETH mid ${formatUsd(await fetchMid("ETH", signal))}` }
  },
  async polymarket(doFetch, signal) {
    const r = await fetchTrending([...SIGNAL_UNDERLYINGS], signal, doFetch).catch((e: unknown) => {
      if (e instanceof TrendingError) return `Trends read failed: ${e.message}`
      throw e
    })
    if (typeof r === "string") return { ok: false, text: r }
    const { markets } = r
    const top = [...markets].sort((a, b) => b.volume24h - a.volume24h)[0]
    if (!top) return { ok: false, text: "No open ETH, BTC, SOL or HYPE markets right now" }
    const odds = headlineOdds(top)
    return { ok: true, text: `Top: '${top.question}' ${probability(odds.price)} ${odds.outcome.toUpperCase()}` }
  },
  async uniswap(doFetch) {
    const q = await fetchQuote("ETH", 1, doFetch)
    if (q.status === "ok") return { ok: true, text: `1 ETH ≈ ${formatUsd(q.quote.usdcPerUnit)} on ${q.quote.pool}` }
    return { ok: false, text: q.status === "no_pool" ? "No pool for ETH" : "Quote failed (RPC unavailable)" }
  },
  async ens(doFetch) {
    const id = await fetchEnsIdentity(ENS_TEST_ADDRESS, doFetch)
    return id ? { ok: true, text: `0xd8dA…6045 → ${id.name}` } : { ok: false, text: "No name returned (RPC failed or no reverse record)" }
  },
  async hedera(doFetch) {
    const res = await doFetch("/api/audit")
    const j = (await res.json()) as Partial<AuditResponse> & { error?: string }
    if (!res.ok) return { ok: false, text: `Audit read failed (${j.error ?? `HTTP ${res.status}`})` }
    if (!j.configured || !j.topicId) return { ok: false, text: "No audit topic on this server" }
    const latest = j.events?.reduce((m, e) => Math.max(m, e.sequenceNumber), 0) ?? 0
    return { ok: true, text: latest ? `Topic ${j.topicId}, latest seq ${latest}` : `Topic ${j.topicId}, no events yet` }
  },
  async mcp(doFetch) {
    const res = await doFetch("/api/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    })
    if (!res.ok) return { ok: false, text: `MCP answered HTTP ${res.status}` }
    const j = (await res.json()) as { result?: { tools?: { name?: unknown }[] } }
    const names = (j.result?.tools ?? []).map((t) => t.name).filter((n): n is string => typeof n === "string")
    return names.length ? { ok: true, text: `Tools: ${names.join(", ")}` } : { ok: false, text: "MCP listed no tools" }
  },
  async news(doFetch, signal) {
    const [latest] = await fetchFeed("coindesk", signal, doFetch)
    return latest ? { ok: true, text: `CoinDesk: ${latest.title}` } : { ok: false, text: "The CoinDesk feed has no stories" }
  },
  async x402(doFetch) {
    const res = await doFetch("/api/x402/summary")
    return res.status === 402
      ? { ok: true, text: "402 Payment Required (as expected, no settlement)" }
      : { ok: false, text: `Expected 402, got HTTP ${res.status}` }
  },
}

export const hasTest = (id: string) => id in TESTS

// Errors become an honest failed result, never a thrown page error.
export async function runConnectorTest(id: string, doFetch: typeof fetch = fetch, signal: AbortSignal = AbortSignal.timeout(10_000)): Promise<TestResult> {
  const test = TESTS[id]
  if (!test) return { ok: false, text: "No live test for this connector" }
  try {
    return await test(doFetch, signal)
  } catch (e) {
    return { ok: false, text: e instanceof Error ? e.message : "Test failed" }
  }
}
