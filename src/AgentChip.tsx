import { useEffect, useState } from "react"
import { Popover } from "radix-ui"
import { ExternalLink } from "lucide-react"
import { BrandMark } from "@/BrandMark"
import { ensAppUrl, fetchAgentEns, type AgentEns } from "@/lib/ens"

// undefined while asking. Kept for the visit, so a later mount shows the chip at once.
let known: AgentEns | null | undefined
export function useAgentEns() {
  const [a, setA] = useState<AgentEns | null | undefined>(known)
  useEffect(() => {
    if (known !== undefined) return
    let live = true
    void fetchAgentEns().then((x) => {
      known = x
      if (live) setA(x)
    })
    return () => {
      live = false
    }
  }, [])
  return a
}

const RECORD_LABEL = { description: "Description", url: "URL", "hedera-topic": "Hedera topic", permissions: "Permissions" } as const

// The agent's ENS identity (v4 Track 7) in the console header: its name, and its text records on click.
export function AgentChip({ collapsed = false }: { collapsed?: boolean }) {
  const a = useAgentEns()
  // Its space is kept while asking, so the sidebar does not shift when the name arrives.
  if (a === undefined) return <div className="h-[34px] animate-pulse rounded-lg bg-raised/30" aria-hidden="true" data-testid="agent-chip-loading" />
  if (!a) return null
  return (
    <Popover.Root>
      <Popover.Trigger
        className={`flex min-w-0 items-center gap-2 rounded-lg border border-raised bg-raised/30 py-1.5 text-xs outline-none hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring ${collapsed ? "justify-center px-1" : "px-2"}`}
        aria-label={`Agent identity: ${a.name}`}
        data-testid="agent-chip"
      >
        <BrandMark id="ens" className="size-5 rounded-md" />
        {!collapsed && (
          <>
            <span className="min-w-0 truncate font-medium">{a.name}</span>
            {a.network === "sepolia" && <span className="rounded bg-status-drifting/15 px-1.5 py-px text-[10px] text-status-drifting">Sepolia</span>}
          </>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={6}
          className="dark z-50 w-72 space-y-3 rounded-xl border border-border bg-card p-4 font-brand text-sm text-foreground shadow-2xl shadow-black/50"
          data-testid="agent-card"
        >
          <div>
            <p className="font-semibold">{a.name}</p>
            <p className="text-xs text-muted-foreground">The agent's ENS name{a.network === "sepolia" ? " on Sepolia testnet" : ""}.</p>
          </div>
          <dl className="space-y-1.5">
            {(Object.keys(RECORD_LABEL) as (keyof typeof RECORD_LABEL)[]).map((k) =>
              a.records[k] ? (
                <div key={k}>
                  <dt className="text-xs text-muted-foreground">{RECORD_LABEL[k]}</dt>
                  <dd className="break-words" data-testid={`agent-record-${k}`}>
                    {a.records[k]}
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
          <a href={ensAppUrl(a)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-accent underline-offset-4 hover:underline">
            Open in the ENS app <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
