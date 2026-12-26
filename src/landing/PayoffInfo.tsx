import { Popover } from "radix-ui"
import { Info, X } from "lucide-react"

// The note beside the hedge builder's result, with the chart's settlement assumption.
export function PayoffInfo() {
  return (
    <Popover.Root>
      <Popover.Trigger className="mt-0.5 shrink-0 rounded-full text-[#8b99ae] outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-[#6e8bff]" aria-label="How the payoff is worked out" data-testid="hb-info">
        <Info className="size-3.5" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content sideOffset={6} className="z-50 max-w-[280px] rounded-xl border border-white/15 bg-[#111B2B] p-3 text-xs leading-relaxed text-[#b4c0d4] shadow-2xl">
          Polymarket settles on its own rules: some markets pay on a touch, not the close. The chart assumes the price at expiry.
          <Popover.Close className="absolute top-1.5 right-1.5 text-[#8b99ae] hover:text-white" aria-label="Close">
            <X className="size-3.5" aria-hidden="true" />
          </Popover.Close>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
