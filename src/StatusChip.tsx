import { Ban, Check, TriangleAlert } from "lucide-react"
import type { GroupStatus } from "@/lib/portfolioRows"

const CHIP = {
  healthy: { text: "Healthy", icon: Check, cls: "bg-status-healthy-bg text-status-healthy" },
  drifting: { text: "Drifting", icon: TriangleAlert, cls: "bg-status-drifting-bg text-status-drifting" },
  breached: { text: "Breached", icon: Ban, cls: "bg-status-breached-bg text-status-breached" },
} as const

// The one status chip: icon + word + fill, never colour alone.
export function StatusChip({ status, testId }: { status: GroupStatus; testId?: string }) {
  const { text, icon: Icon, cls } = CHIP[status]
  return (
    <span data-testid={testId} className={`inline-flex h-[22px] shrink-0 items-center gap-1 rounded-full px-2 text-meta font-medium whitespace-nowrap ${cls}`}>
      <Icon aria-hidden="true" className="size-3" />
      {text}
    </span>
  )
}
