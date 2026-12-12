import { useEffect, useState } from "react"
import { ChevronDown, ScrollText } from "lucide-react"
import { HederaReceipt } from "@/HederaReceipt"
import { useAuditTopic } from "@/lib/useAuditTopic"
import { postLedger } from "@/lib/audit/postEvent"
import type { Session } from "@/lib/chatStore"
import { ledgerEvent, trailHash, trailOf, type Trail } from "@/lib/ledger"
import { loadPermissions } from "@/lib/permissions"

const KEY = "midbook.ledger.v1"
const n = (k: number, word: string) => `${k} ${word}${k === 1 ? "" : "s"}`
type Anchored = { hash: string; trail: Trail }
function loadAnchored(id: string): Anchored | null {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Anchored>
    return all[id] ?? null
  } catch {
    return null
  }
}
function saveAnchored(id: string, a: Anchored) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Anchored>
    localStorage.setItem(KEY, JSON.stringify({ ...all, [id]: a }))
  } catch {
    // Storage full or blocked: the receipt still shows for this page.
  }
}

// The agent ledger at the foot of a chat: the session's decision trail, anchored on Hedera as one message, so
// anyone can audit why the agent acted.
export function SessionLedger({ s }: { s: Session }) {
  const topic = useAuditTopic()
  const trail = trailOf(s, loadPermissions())
  const [hash, setHash] = useState<string | null>(null)
  const [anchored, setAnchored] = useState(() => loadAnchored(s.id))
  const [state, setState] = useState<"idle" | "posting" | "failed">("idle")
  const [open, setOpen] = useState(false)
  const key = JSON.stringify(trail)
  useEffect(() => {
    let live = true
    void trailHash(JSON.parse(key) as Trail).then((h) => live && setHash(h))
    return () => {
      live = false
    }
  }, [key])
  const size = trail.news.length + trail.markets.length + trail.tools.length + trail.intents.length
  // Only a chat that stated an intent gets the ledger: plain questions and reads have nothing to put on Hedera.
  if (!topic || size === 0 || trail.intents.length === 0) return null
  const current = anchored?.hash === hash

  async function anchor() {
    setState("posting")
    const event = await ledgerEvent(trail)
    const item = await postLedger(event)
    if (!item) return setState("failed")
    const a = { hash: event.trailHash, trail }
    saveAnchored(s.id, a)
    setAnchored(a)
    setState("idle")
  }
  const shown = anchored?.trail ?? trail

  return (
    <section aria-label="Agent ledger" className="space-y-3 rounded-2xl border border-raised bg-panel/50 p-4" data-testid="session-ledger">
      <div className="flex flex-wrap items-center gap-2">
        <ScrollText className="size-4 text-accent" aria-hidden="true" />
        <h3 className="text-sm font-semibold">Agent ledger</h3>
        <span className="text-xs text-muted-foreground" data-testid="session-ledger-counts">
          {trail.news.length} news · {n(trail.markets.length, "market")} · {n(trail.tools.length, "read")} · {n(trail.intents.length, "intent")} · caps ${trail.permission.maxOrderUsd}/order, drift{" "}
          {trail.permission.driftPct}%
        </span>
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => void anchor()}
          disabled={state === "posting" || current || hash === null}
          className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-[#04131a] outline-none hover:bg-accent/90 focus-visible:ring-2 focus-visible:ring-ring disabled:bg-raised disabled:text-muted-foreground"
          data-testid="session-ledger-anchor"
        >
          {state === "posting" ? "Anchoring…" : current ? "Anchored" : anchored ? "Anchor again" : "Anchor on Hedera"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">
        The whole decision trail is hashed and the hash goes on Hedera, so anyone can check why the agent acted. The trail itself stays in this
        browser.
      </p>
      {state === "failed" && <p className="text-xs text-status-breached">Could not record it on Hedera just now. Try again.</p>}
      <HederaReceipt id={s.id} testId="ledger-receipt" />
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" data-testid="session-ledger-toggle">
        <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        {open ? "Hide" : "Show"} the trail{anchored ? " as anchored" : ""}
      </button>
      {open && (
        <div className="grid gap-3 text-xs sm:grid-cols-2" data-testid="session-ledger-trail">
          <TrailList title="News cited" items={shown.news.map((n) => `${n.source}: ${n.title}`)} />
          <TrailList title="Markets read" items={shown.markets.map((m) => (m.outcome ? `${m.question} (${m.outcome} ${Math.round((m.price ?? 0) * 100)}%)` : m.question))} />
          <TrailList title="Tool reads" items={shown.tools} />
          <TrailList title="Intents" items={shown.intents.map((i) => `${i.side === "sell" ? "Sell" : "Buy"} ${i.size} ${i.market}-PERP · ${i.status}`)} />
        </div>
      )}
    </section>
  )
}

function TrailList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="min-w-0">
      <p className="mb-1 font-medium">{title}</p>
      {items.length === 0 ? (
        <p className="text-subtle">None</p>
      ) : (
        <ul className="space-y-0.5 text-muted-foreground">
          {items.map((x, i) => (
            <li key={i} className="break-words">
              {x}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
