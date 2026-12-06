// The one keyless public Ethereum JSON-RPC transport, shared by the M9 quote and the M10 ENS resolve.
// Read-only: eth_call only. The optional MIDBOOK_ETH_RPC_URL is server-side env, never a key in a committed file.

export const DEFAULT_ETH_RPC_URL = "https://ethereum-rpc.publicnode.com"

// reverted: the node answered with a JSON-RPC error (an execution revert, or a node-side rejection).
// Otherwise the transport itself failed. Callers that only need "no result" can ignore the difference.
export type EthCall = { ok: true; result: unknown } | { ok: false; reverted: boolean }

// `from` is only for a call that checks its caller (a static Uniswap collect by the position's owner). Nothing is sent.
export async function ethCall(
  to: string,
  data: string,
  { fetch: doFetch, rpcUrl = DEFAULT_ETH_RPC_URL, from }: { fetch: typeof fetch; rpcUrl?: string; from?: string },
): Promise<EthCall> {
  let json: { result?: unknown; error?: unknown }
  try {
    const res = await doFetch(rpcUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data, ...(from ? { from } : {}) }, "latest"] }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return { ok: false, reverted: false }
    json = (await res.json()) as typeof json
  } catch {
    return { ok: false, reverted: false }
  }
  if (json.error !== undefined) return { ok: false, reverted: true }
  return { ok: true, result: json.result }
}
