// Client side of the read-only ENS identity. Talks only to the server's /api/ens route (dev server and `pnpm start`).
export type EnsIdentity = { name: string; avatar: string | null }

// Never invents a name: anything that is not a well-formed answer, or any failure, is null (the caller shows the short address).
async function get(query: string, doFetch: typeof fetch): Promise<EnsIdentity | null> {
  try {
    const res = await doFetch(`/api/ens?${query}`)
    const j = (await res.json()) as { ok?: boolean; name?: unknown; avatar?: unknown }
    if (!j.ok || typeof j.name !== "string" || !j.name) return null
    return { name: j.name, avatar: typeof j.avatar === "string" && j.avatar.startsWith("https://") ? j.avatar : null }
  } catch {
    return null
  }
}

export const fetchEnsIdentity = (address: string, doFetch: typeof fetch = fetch) => get(`address=${encodeURIComponent(address)}`, doFetch)
// The agent's own name (v4 Track 7): on Sepolia for the testnet subname, with its text records. One read per page.
export type AgentEns = EnsIdentity & {
  network: "mainnet" | "sepolia"
  records: Partial<Record<"description" | "url" | "hedera-topic" | "permissions", string>>
  // The address the name resolves to, read live; null when the read did not return one.
  address?: string | null
}
const RECORD_KEYS = ["description", "url", "hedera-topic", "permissions"] as const
let agentRequest: Promise<AgentEns | null> | null = null
export function fetchAgentEns(doFetch?: typeof fetch): Promise<AgentEns | null> {
  // Cached for the page; an injected fetch (tests) always reads afresh.
  if (doFetch) return readAgent(doFetch)
  agentRequest ??= readAgent(fetch)
  return agentRequest
}

async function readAgent(doFetch: typeof fetch): Promise<AgentEns | null> {
  try {
    const res = await doFetch("/api/ens?agent=1")
    const j = (await res.json()) as { ok?: boolean; name?: unknown; avatar?: unknown; network?: unknown; records?: unknown; address?: unknown }
    if (!j.ok || typeof j.name !== "string" || !j.name) return null
    const raw = typeof j.records === "object" && j.records !== null ? (j.records as Record<string, unknown>) : {}
    const records = Object.fromEntries(RECORD_KEYS.flatMap((k) => (typeof raw[k] === "string" ? [[k, raw[k] as string]] : [])))
    return {
      name: j.name,
      avatar: typeof j.avatar === "string" && j.avatar.startsWith("https://") ? j.avatar : null,
      network: j.network === "sepolia" ? "sepolia" : "mainnet",
      records,
      address: typeof j.address === "string" && /^0x[0-9a-fA-F]{40}$/.test(j.address) ? j.address : null,
    }
  } catch {
    return null
  }
}

export const ensAppUrl = (a: AgentEns) => `https://${a.network === "sepolia" ? "sepolia." : ""}app.ens.domains/${encodeURIComponent(a.name)}`

// What a row shows: the name when there is one, otherwise the short address.
export const displayName = (address: string, identity: EnsIdentity | null | undefined, short: (a: string) => string) =>
  identity?.name ?? short(address)

// The address an ENS name points to (for adding "name.eth" to a cluster). null when it has none or the lookup fails.
export async function fetchEnsAddress(name: string, doFetch: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await doFetch(`/api/ens?name=${encodeURIComponent(name.trim().toLowerCase())}`)
    const j = (await res.json()) as { ok?: boolean; address?: unknown }
    return j.ok && typeof j.address === "string" && /^0x[0-9a-fA-F]{40}$/.test(j.address) ? j.address : null
  } catch {
    return null
  }
}
