// GET /api/connectors: the Plugins page list. Each status is computed here from env PRESENCE only (booleans)
// plus static capability info. No env value, key or URL from env is ever returned or logged, and nothing here
// touches the network, so there is no guard: it is the same answer for every caller.
import type { IncomingMessage, ServerResponse } from "node:http"
import { DEFAULT_ETH_RPC_URL } from "../eth.ts"
import { HcsConfigError, readConfigTopicId, resolveTopicId } from "../hcs/config.ts"
import type { Connector, ConnectorsResponse } from "../../src/lib/connectors.ts"
import { fail, sendReply, type Reply } from "./audit-route.ts"

type Env = Record<string, string | undefined>

export type ConnectorsInput = {
  env: Env
  // Whether the testnet signer can sign: the execute route's own check, passed in because dev and prod read it
  // from different env objects (see server/hcs/vite-plugin.ts).
  signerConfigured: boolean
  configTopicId: string | null
}

const has = (env: Env, name: string) => Boolean(env[name]?.trim())

function topicId(env: Env, configTopicId: string | null): string | null {
  try {
    return resolveTopicId(env, configTopicId)
  } catch (e) {
    if (e instanceof HcsConfigError) return null
    throw e
  }
}

// Says which RPC the Ethereum reads use without naming a custom URL (it may carry a key).
function rpcNote(env: Env): string {
  return has(env, "MIDBOOK_ETH_RPC_URL")
    ? "Ethereum mainnet eth_call through the server's own RPC (MIDBOOK_ETH_RPC_URL)."
    : `Ethereum mainnet eth_call through the keyless public RPC ${new URL(DEFAULT_ETH_RPC_URL).host}.`
}

// Planned connectors, each a one-entry change to ship (swap the status and capabilities when the connector lands).
const UPCOMING: Connector[] = [
  {
    id: "polymarket",
    name: "Polymarket",
    summary: "Your positions and live odds, turned into hedge ideas.",
    status: "read_only",
    capabilities: [
      { kind: "read", label: "Read trends", status: "read_only" },
      { kind: "execute", label: "Suggestions only, no execution", status: "read_only" },
    ],
    note: "Suggestions only, no execution. Trending markets from the public Gamma API (no key), turned into hedge suggestions in chat. Polymarket is mainnet-only, so Midbook never places orders there.",
  },
  {
    id: "news",
    name: "News",
    summary: "Attach crypto news sources the agent can cite.",
    status: "read_only",
    capabilities: [{ kind: "read", label: "Read RSS", status: "live" }],
    note: "Live, read-only RSS from CoinDesk, The Block, Decrypt and Cointelegraph (no key). Attach a story in chat and the agent cites it.",
  },
]

export function listConnectors({ env, signerConfigured, configTopicId }: ConnectorsInput): Connector[] {
  const topic = topicId(env, configTopicId)
  const operator = has(env, "HEDERA_ACCOUNT_ID") && has(env, "HEDERA_PRIVATE_KEY")
  const telegram = has(env, "TELEGRAM_BOT_TOKEN")
  const llm = has(env, "OPENROUTER_API_KEY")
  return [
    {
      id: "hyperliquid",
      name: "Hyperliquid",
      summary: "Spot and perp positions, funding and fills.",
      status: "live",
      capabilities: [
        { kind: "read", label: "Read", status: "live" },
        signerConfigured
          ? { kind: "execute", label: "Execute testnet", status: "testnet" }
          : { kind: "execute", label: "Execute", status: "not_configured" },
      ],
      note: signerConfigured
        ? "Reads the public info API with no key. Orders go to testnet only, each needing a single-use approval."
        : "Reads the public info API with no key. Testnet execution is not configured on this server.",
    },
    {
      id: "uniswap",
      name: "Uniswap v3",
      summary: "Spot price check for an onchain hedge alternative.",
      status: "read_only",
      capabilities: [{ kind: "quote", label: "Quote", status: "read_only" }],
      note: `${rpcNote(env)} QuoterV2 only: no swap, no signing.`,
    },
    {
      id: "ens",
      name: "ENS",
      summary: "Names and avatars for watched addresses and the agent.",
      status: "read_only",
      capabilities: [{ kind: "resolve", label: "Resolve", status: "read_only" }],
      note: rpcNote(env),
    },
    {
      id: "hedera",
      name: "Hedera HCS",
      summary: "Tamper-evident audit log of every intent, approval and result.",
      status: topic ? "live" : "not_configured",
      capabilities: [
        { kind: "read", label: "Read log", status: topic ? "live" : "not_configured" },
        { kind: "audit", label: "Post audit", status: topic && operator ? "configured" : "not_configured" },
      ],
      note: topic
        ? `Testnet topic, read from the public mirror node. ${operator ? "Posting is configured (testnet only, no HBAR transfers)." : "Posting is not configured: no operator account on this server."}`
        : "No testnet topic is set.",
    },
    {
      id: "mcp",
      name: "MCP server",
      summary: "Lets other agents read your hedge groups and explanations.",
      status: "read_only",
      capabilities: [{ kind: "tools", label: "Read tools", status: "read_only" }],
      note: "POST /api/mcp (and pnpm mcp over stdio): read-only tools group_summary and explain_group. No execution.",
    },
    {
      id: "x402",
      name: "x402 paywall",
      summary: "A pay-per-call summary endpoint for agents.",
      status: "read_only",
      capabilities: [{ kind: "paywall", label: "402 challenge", status: "read_only" }],
      note: "GET /api/x402/summary always answers 402 Payment Required. Read-only, no settlement: no wallet or payee.",
    },
    {
      id: "telegram",
      name: "Telegram bot",
      summary: "Drift alerts and approvals in your chat.",
      status: telegram ? "configured" : "not_configured",
      capabilities: [{ kind: "alerts", label: "Alerts", status: telegram ? "configured" : "not_configured" }],
      note: telegram
        ? "A bot token is set. The bot runs as a separate process (pnpm bot), so this page cannot tell whether it is running."
        : "No bot token on this server. The bot runs as a separate process (pnpm bot) with its own env.",
    },
    {
      id: "openrouter",
      name: "OpenRouter LLM",
      summary: "Plain-words explanations of PnL and drift.",
      status: llm ? "configured" : "not_configured",
      capabilities: [{ kind: "explain", label: "Explain", status: llm ? "configured" : "not_configured" }],
      note: llm ? "Explain asks the model, and falls back to the rule-based text if it fails." : "No model key: Explain returns the rule-based text.",
    },
    ...UPCOMING,
  ]
}

export function handleConnectors(req: { method?: string }, input: ConnectorsInput & { offline: boolean }): Reply {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  const body: ConnectorsResponse = { connectors: listConnectors(input), offline: input.offline }
  return { status: 200, json: body }
}

// The hcs.config.json topic is read per request, like the audit route's getTopicId.
export function handleConnectorsHttp(req: IncomingMessage, res: ServerResponse, opts: { env: Env; signerConfigured: () => boolean }) {
  const { env } = opts
  sendReply(req, res, handleConnectors(req, { env, signerConfigured: opts.signerConfigured(), configTopicId: env.HEDERA_TOPIC_ID ? null : readConfigTopicId(), offline: env.MIDBOOK_AUDIT_OFFLINE === "1" }))
}
