// The agent ledger: a session's decision trail (the news it cited, the markets it read, the tool reads,
// the intents and the permission in force), hashed. The hash and the counts go in the audit log as one event; the trail
// stays in this browser, so anyone holding it can recompute the hash and compare.
import { sortKeys } from "./audit/audit"
import type { Session } from "./chatStore"
import type { Permissions } from "./permissions"

export type Trail = {
  sessionId: string
  news: { source: string; title: string; url: string }[]
  markets: { question: string; outcome?: string; price?: number }[]
  tools: string[]
  intents: { id: string; side: string; size: number; market: string; status: string }[]
  permission: { maxOrderUsd: number; maxDayUsd: number; driftPct: number; coins: string[] }
}

export function trailOf(s: Session, p: Permissions): Trail {
  const news = new Map<string, Trail["news"][number]>()
  const markets = new Map<string, Trail["markets"][number]>()
  const tools: string[] = []
  const intents: Trail["intents"] = []
  const addNews = (x: { url: string; title: string; sourceName: string }) => news.set(x.url, { source: x.sourceName, title: x.title, url: x.url })
  for (const m of s.messages) {
    if (m.role === "user") {
      for (const a of m.attachments ?? []) {
        if (a.kind === "news") addNews(a)
        if (a.kind === "market") markets.set(a.question, { question: a.question, outcome: a.outcome, price: a.price })
      }
      continue
    }
    if (m.kind === "check") for (const t of m.steps) if (t.status !== "error") tools.push(`${t.title}: ${t.result}`)
    if (m.kind === "agent") for (const t of m.steps) if (t.status === "ok") tools.push(t.result ? `${t.title}: ${t.result}` : t.title)
    if (m.kind === "explain") for (const x of m.sources ?? []) addNews(x)
    if (m.kind === "trends") {
      if (m.step && m.status === "done" && m.step.status !== "error") tools.push(`${m.step.title}: ${m.step.result}`)
      for (const x of m.suggestions) markets.set(x.market.question, { question: x.market.question })
    }
    if (m.kind === "plan") {
      for (const x of m.cited ?? []) addNews(x)
      const d = m.draft
      intents.push({ id: d.id, side: d.side, size: d.size, market: d.market, status: m.exec?.ok ? `${d.status}, ${m.exec.status}` : d.status })
    }
  }
  return {
    sessionId: s.id,
    news: [...news.values()],
    markets: [...markets.values()],
    tools,
    intents,
    permission: { maxOrderUsd: p.maxOrderUsd, maxDayUsd: p.maxDayUsd, driftPct: p.driftPct, coins: [...p.coins] },
  }
}

async function sha256Hex(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("")
}

export const trailHash = (t: Trail) => sha256Hex(JSON.stringify(sortKeys(t)))

// The event that goes in the audit log: the hash and counts, never the trail itself (it can hold story titles and URLs).
export async function ledgerEvent(t: Trail) {
  return {
    type: "session_ledger" as const,
    sessionId: t.sessionId,
    trailHash: await trailHash(t),
    news: t.news.length,
    markets: t.markets.length,
    tools: t.tools.length,
    maxOrderUsd: t.permission.maxOrderUsd,
    driftPct: t.permission.driftPct,
  }
}
