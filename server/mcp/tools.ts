// Read-only MCP tools over existing Midbook state. No execution, no state-intent write, no payment settlement.
import { DEMO_PORTFOLIO, DATA_SOURCE_LABEL, type DataSource } from "../../src/lib/demo.ts"
import { buildExplainInput, templateExplanation } from "../../src/lib/explain.ts"
import { pct } from "../../src/lib/format.ts"
import {
  groupLegs,
  isDriftAlert,
  isLiqAlert,
  isLiqDistanceAbsurd,
  type HedgeGroup,
} from "../../src/lib/hedge.ts"
import { ADDRESS_RE, fetchPortfolio, type Portfolio } from "../../src/lib/hyperliquid.ts"

export const MCP_PROTOCOL_VERSION = "2024-11-05"
export const MCP_SERVER_VERSION = "0.0.0"

export type ToolDeps = {
  fetchPortfolio?: typeof fetchPortfolio
  now?: () => Date
}

export type GroupView = {
  underlying: string
  hedged: boolean
  driftPct: number | null
  fundingHourlyPct: number | null
  fundingAnnualPct: number | null
  fundingReceivedUsd: number | null
  liqDistancePct: number | null
  flags: string[]
}

export type GroupSummary = {
  source: DataSource
  sourceLabel: string
  address: string | null
  groups: GroupView[]
}

type JsonSchema = { type: "object"; properties: Record<string, { type: string; description: string }>; required?: string[] }

export type ToolDef = { name: string; description: string; inputSchema: JsonSchema }

export const TOOLS: ToolDef[] = [
  {
    name: "group_summary",
    description:
      "Read-only hedge-group summary (drift, funding, liquidation distance) for a public Hyperliquid address, or Midbook demo data. Nothing is sent to the exchange.",
    inputSchema: {
      type: "object",
      properties: {
        demo: { type: "boolean", description: "If true, return the labelled demo portfolio (no network)." },
        address: { type: "string", description: "A 42-character 0x Hyperliquid address. Ignored when demo is true." },
      },
    },
  },
  {
    name: "explain_group",
    description:
      "Rule-based explanation of one hedge group from the demo portfolio or a public Hyperliquid address. Read-only; no LLM key is used.",
    inputSchema: {
      type: "object",
      properties: {
        underlying: { type: "string", description: "The group to explain, e.g. ETH." },
        demo: { type: "boolean", description: "If true, use the labelled demo portfolio (no network)." },
        address: { type: "string", description: "A 42-character 0x Hyperliquid address. Ignored when demo is true." },
      },
      required: ["underlying"],
    },
  },
]

export function serverInfo(env: { MIDBOOK_AGENT_ENS?: string } = {}): { name: string; version: string } {
  const ens = env.MIDBOOK_AGENT_ENS?.trim()
  return { name: ens ? `Midbook (${ens})` : "Midbook", version: MCP_SERVER_VERSION }
}

const flagsOf = (g: HedgeGroup): string[] => [
  ...(isDriftAlert(g.drift) ? ["drifted"] : []),
  ...(isLiqAlert(g.liqDistance) ? ["near_liquidation"] : []),
  ...(isLiqDistanceAbsurd(g.liqDistance) ? ["liq_distance_likely_account_wide"] : []),
]

export function viewGroup(g: HedgeGroup): GroupView {
  return {
    underlying: g.underlying,
    hedged: g.hedged,
    driftPct: g.drift === null ? null : Math.round(g.drift * 100) / 100,
    fundingHourlyPct: g.fundingHourlyPct,
    fundingAnnualPct: g.fundingAnnualPct,
    fundingReceivedUsd: g.fundingReceivedUsd,
    liqDistancePct: g.liqDistance,
    flags: flagsOf(g),
  }
}

export function summarise(portfolio: Portfolio, source: DataSource, address: string | null): GroupSummary {
  const groups = groupLegs(portfolio.positions, portfolio.balances, portfolio.markets).map(viewGroup)
  return { source, sourceLabel: DATA_SOURCE_LABEL[source], address, groups }
}

type Load = { ok: true; portfolio: Portfolio; source: DataSource; address: string | null } | { ok: false; error: string }

async function loadPortfolio(args: Record<string, unknown>, deps: ToolDeps): Promise<Load> {
  if (args.demo === true) return { ok: true, portfolio: DEMO_PORTFOLIO, source: "demo", address: null }
  const address = args.address
  if (typeof address !== "string" || !ADDRESS_RE.test(address)) {
    return { ok: false, error: "Provide demo: true, or address as a 42-character 0x Hyperliquid address." }
  }
  const fetchPf = deps.fetchPortfolio ?? fetchPortfolio
  try {
    const portfolio = await fetchPf(address, AbortSignal.timeout(15_000))
    return { ok: true, portfolio, source: "live", address }
  } catch {
    return { ok: false, error: "Couldn't read Hyperliquid, nothing changed." }
  }
}

export type ToolResult = { ok: true; data: unknown } | { ok: false; error: string }

export async function callTool(name: string, args: Record<string, unknown>, deps: ToolDeps = {}): Promise<ToolResult> {
  if (name !== "group_summary" && name !== "explain_group") return { ok: false, error: `Unknown tool: ${name}` }
  const loaded = await loadPortfolio(args, deps)
  if (!loaded.ok) return loaded
  const { portfolio, source, address } = loaded
  if (name === "group_summary") return { ok: true, data: summarise(portfolio, source, address) }
  const underlying = typeof args.underlying === "string" ? args.underlying : ""
  if (!underlying) return { ok: false, error: "underlying is required." }
  const group = groupLegs(portfolio.positions, portfolio.balances, portfolio.markets).find((g) => g.underlying === underlying)
  if (!group) return { ok: false, error: `No group named ${underlying}.` }
  const explanation = templateExplanation(buildExplainInput(group, portfolio))
  return {
    ok: true,
    data: {
      source,
      sourceLabel: DATA_SOURCE_LABEL[source],
      address,
      underlying,
      explanation,
      drift: group.drift === null ? null : pct(group.drift),
    },
  }
}
