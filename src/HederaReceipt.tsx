import { useCallback, useEffect, useState, useSyncExternalStore } from "react"
import { useAgentEns } from "@/AgentChip"
import { CircleCheck, CircleX, ExternalLink, LoaderCircle, ShieldCheck } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { hashscanTopicUrl } from "@/lib/audit/client"
import { auditTopic, getReceipts, subscribeReceipts, verifyReceipt, type ReceiptKind, type Verdict } from "@/lib/audit/receipt"

const LABEL: Record<ReceiptKind, string> = {
  drafted: "Intent",
  denied: "Denied",
  approved: "Your approval",
  rejected: "Rejected",
  executed: "Fill",
  ledger: "Decision trail",
}
const WHY: Record<Exclude<Verdict, { ok: true }>["reason"], string> = {
  mismatch: "Does not match the record on Hedera",
  not_found: "Not on the mirror node yet, try again in a few seconds",
  unreachable: "Could not reach the Hedera mirror node",
}

export function useAuditTopic() {
  const [topic, setTopic] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    void auditTopic().then((t) => live && setTopic(t))
    return () => {
      live = false
    }
  }, [])
  return topic
}

// "Receipt on Hedera" for one intent (or one session's ledger): each recorded step with the SHA-256 of its message,
// and Verify, which re-reads every message from the public mirror node and checks the hash against this record.
export function HederaReceipt({ id, testId = "hedera-receipt" }: { id: string; testId?: string }) {
  const get = useCallback(() => getReceipts(id), [id])
  const receipts = useSyncExternalStore(subscribeReceipts, get)
  const topic = useAuditTopic()
  const agent = useAgentEns()
  const [verdicts, setVerdicts] = useState<Record<number, Verdict | "checking">>({})
  if (receipts.length === 0) return null
  const sorted = [...receipts].sort((a, b) => a.seq - b.seq)

  async function verify(t: string) {
    setVerdicts(Object.fromEntries(sorted.map((r) => [r.seq, "checking" as const])))
    const out = await Promise.all(sorted.map((r) => verifyReceipt(t, r)))
    setVerdicts(Object.fromEntries(sorted.map((r, i) => [r.seq, out[i]])))
  }
  const all = sorted.map((r) => verdicts[r.seq])
  const verified = all.every((v) => v !== undefined && v !== "checking" && v.ok)
  const checking = all.some((v) => v === "checking")

  return (
    <section aria-label="Receipt on Hedera" className="space-y-2.5 rounded-xl border border-border bg-background/40 p-3.5 text-sm" data-testid={testId}>
      <div className="flex flex-wrap items-center gap-2">
        <BrandMark id="hedera" className="size-6 rounded-full" />
        <span className="font-medium">Receipt on Hedera</span>
        {verified && (
          <span className="inline-flex items-center gap-1 rounded-full bg-status-healthy-bg px-2 py-0.5 text-xs text-status-healthy" data-testid={`${testId}-verified`}>
            <ShieldCheck className="size-3.5" aria-hidden="true" /> Verified
          </span>
        )}
        <span className="flex-1" />
        {topic && (
          <>
            <button
              type="button"
              onClick={() => void verify(topic)}
              disabled={checking}
              className="rounded-lg border border-border px-2.5 py-1 text-xs font-medium outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              data-testid={`${testId}-verify`}
            >
              {checking ? "Verifying…" : "Verify"}
            </button>
            <a
              href={hashscanTopicUrl(topic)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-accent underline-offset-4 hover:underline"
              data-testid={`${testId}-link`}
            >
              HashScan <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          </>
        )}
      </div>
      <ul className="space-y-1.5">
        {sorted.map((r) => {
          const v = verdicts[r.seq]
          return (
            <li key={r.seq} className="flex flex-wrap items-center gap-x-2 gap-y-0.5" data-testid={`${testId}-row`}>
              <span className="w-28 shrink-0 text-muted-foreground">{LABEL[r.kind]}</span>
              <span className="font-figure text-xs">#{r.seq}</span>
              <span className="font-figure text-xs text-subtle" title={`SHA-256 ${r.hash}`}>
                {r.hash.slice(0, 8)}…{r.hash.slice(-6)}
              </span>
              {v === "checking" ? (
                <LoaderCircle className="size-3.5 animate-spin text-subtle" aria-label="Checking" />
              ) : v?.ok ? (
                <CircleCheck className="size-4 text-status-healthy" aria-label="Matches Hedera" />
              ) : v ? (
                <span className="inline-flex items-center gap-1 text-xs text-status-breached">
                  <CircleX className="size-3.5" aria-hidden="true" /> {WHY[v.reason]}
                </span>
              ) : null}
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted-foreground" data-testid={`${testId}-agent`}>
        {agent ? (
          <>
            Signed off by <span className="font-medium text-foreground">{agent.name}</span>
            {agent.network === "sepolia" ? " (ENS on Sepolia)" : ""}. Every move the agent makes is provable on Hedera.
          </>
        ) : (
          "Every move the agent makes is provable on Hedera."
        )}
      </p>
    </section>
  )
}
