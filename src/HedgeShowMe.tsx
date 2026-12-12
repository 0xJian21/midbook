import { useEffect, useState } from "react"
import { Dialog } from "radix-ui"
import { Play, X } from "lucide-react"
import { BrandMark } from "@/BrandMark"

// "Show me": a short animated explainer of the perp + prediction hedge. Both legs land, then the band of prices where
// the pair makes money lights up. Illustrative shape only; the calculator beside it has the real numbers.
export function HedgeShowMe({ underlying, side }: { underlying: string; side: "long" | "short" }) {
  const [open, setOpen] = useState(false)
  const [run, setRun] = useState(0)
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (!open) return
    // oxlint-disable-next-line react/set-state-in-effect -- restart the walkthrough on open or replay
    setStep(0)
    const ts = [setTimeout(() => setStep(1), 500), setTimeout(() => setStep(2), 1500), setTimeout(() => setStep(3), 2600)]
    return () => ts.forEach(clearTimeout)
  }, [open, run])
  const outcome = side === "short" ? "YES on a rise" : "YES on a fall"
  // Payoff shape: the perp line, then the step where the prediction leg pays.
  const path = side === "short" ? "M10,40 L120,70 L120,30 L230,62 L290,80" : "M10,80 L70,62 L180,30 L180,70 L290,40"
  const band = side === "short" ? { x: 60, w: 110 } : { x: 130, w: 110 }
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-full border border-raised px-3.5 py-1.5 text-sm outline-none hover:bg-raised/60 focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="hedge-show-me"
        >
          <Play className="size-3.5 text-accent" aria-hidden="true" /> Show me
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 animate-in fade-in" />
        <Dialog.Content
          className="fixed top-1/2 left-1/2 z-50 w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded-2xl border border-raised bg-panel p-5 shadow-2xl"
          data-testid="hedge-show-me-dialog"
          data-step={step}
        >
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-base font-semibold">How the hedge works</Dialog.Title>
            <Dialog.Close className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-raised" aria-label="Close">
              <X className="size-4" aria-hidden="true" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-sm text-muted-foreground">
            Two legs that lose on opposite moves. Where one loses, the other pays.
          </Dialog.Description>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className={`leg-in flex items-center gap-2.5 rounded-xl border border-raised p-3 ${step >= 1 ? "is-in" : ""}`}>
              <BrandMark id="hyperliquid" className="size-7 rounded-md" />
              <div className="min-w-0 text-sm">
                <p className="font-medium">
                  {side === "short" ? "Short" : "Long"} {underlying} perp
                </p>
                <p className="text-xs text-muted-foreground">Hyperliquid · Testnet</p>
              </div>
            </div>
            <div className={`leg-in flex items-center gap-2.5 rounded-xl border border-raised p-3 ${step >= 2 ? "is-in" : ""}`}>
              <BrandMark id="polymarket" className="size-7 rounded-md" />
              <div className="min-w-0 text-sm">
                <p className="font-medium">{outcome}</p>
                <p className="text-xs text-muted-foreground">Polymarket · pays past the threshold</p>
              </div>
            </div>
          </div>
          <svg viewBox="0 0 300 100" className="h-40 w-full rounded-xl bg-background/50" role="img" aria-label="Combined profit and loss across prices, with the profit band lit">
            <line x1="0" y1="55" x2="300" y2="55" stroke="#8B99AE" strokeOpacity="0.5" />
            <rect x={band.x} y="8" width={band.w} height="84" rx="4" className={`band ${step >= 3 ? "is-lit" : ""}`} />
            <path d={path} fill="none" stroke="var(--color-accent)" strokeWidth="2.4" className={`draw ${step >= 2 ? "is-drawn" : ""}`} pathLength={1} />
            <text x={band.x + band.w / 2} y="96" textAnchor="middle" fontSize="9" fill="var(--color-status-healthy)" className={`band-label ${step >= 3 ? "is-lit" : ""}`}>
              profit zone
            </text>
          </svg>
          <div className="flex justify-end">
            <button type="button" onClick={() => setRun((r) => r + 1)} className="text-sm text-accent underline-offset-4 hover:underline">
              Play again
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
