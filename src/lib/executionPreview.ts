// What the intent card previews for the testnet order: the size /api/execute would order at the live testnet
// price (the server sizes it, from the same mid and rule), else the demo-mark size, always labelled which.
// Never invents a price.
export type ExecutionPreview =
  | { source: "testnet"; size: number; mid: number }
  | { source: "demo"; size: number; mark: number }

type PreviewDraft = { market: string; side: "sell" | "buy"; size: number; notionalUsd: number }

export const demoPreview = (d: PreviewDraft): ExecutionPreview => ({ source: "demo", size: d.size, mark: d.notionalUsd / d.size })

export async function fetchExecutionPreview(d: PreviewDraft, signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<ExecutionPreview> {
  try {
    const q = new URLSearchParams({ market: d.market, side: d.side, notional: String(d.notionalUsd) })
    const res = await doFetch(`/api/execute-preview?${q}`, { signal })
    const j = (await res.json()) as { ok?: unknown; mid?: unknown; size?: unknown }
    if (res.ok && j.ok === true && typeof j.mid === "number" && j.mid > 0 && typeof j.size === "number" && j.size > 0) {
      return { source: "testnet", size: j.size, mid: j.mid }
    }
  } catch {
    // Falls back to the demo price below.
  }
  return demoPreview(d)
}
