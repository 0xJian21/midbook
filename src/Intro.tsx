import { useEffect, useState } from "react"
import Logo from "./Logo"

// /intro: five silent slides from the landing's beats, auto-advancing every 5 s, for screen-recording before the
// live demo. No sound. Click or press → to skip ahead, ← to go back.
const SLIDES = [
  { kicker: "The problem", title: "Your hedge drifts every day.", body: "Long spot, short the perp on Hyperliquid. Funding flips, prices move, and you find out near liquidation." },
  { kicker: "Midbook", title: "An agent for your whole on-chain portfolio.", body: "It reads your wallets, explains what's off in plain dollars, and states every fix as an intent you approve once." },
  { kicker: "In dollars", title: "You hold 103 SOL. A 10% drop costs $1,030.", body: "After one $300 order the perp short pays it back. Net: $0. Inside your $500 cap." },
  { kicker: "Trust", title: "No keys. Never withdraws. Provable.", body: "One single-use approval per move, one order on Hyperliquid testnet, and every step on Hedera, signed off by midbook.eth." },
  { kicker: "Built on", title: "Hyperliquid · Uniswap · Hedera · ENS", body: "Live demo next." },
]
const STEP_MS = 5000

export default function Intro() {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (i >= SLIDES.length - 1) return
    const t = setTimeout(() => setI((x) => x + 1), STEP_MS)
    return () => clearTimeout(t)
  }, [i])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") setI((x) => Math.min(SLIDES.length - 1, x + 1))
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  const s = SLIDES[i]
  return (
    <main
      className="dark relative grid min-h-svh cursor-pointer place-items-center overflow-hidden bg-[#070b16] px-8 font-brand text-foreground"
      onClick={() => setI((x) => Math.min(SLIDES.length - 1, x + 1))}
      data-testid="intro"
      data-slide={i}
    >
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[56rem] -translate-x-1/2 rounded-full bg-accent/15 blur-3xl" aria-hidden="true" />
      <div className="absolute top-8 left-8">
        <Logo />
      </div>
      <section key={i} className="relative max-w-4xl space-y-6 text-center animate-in fade-in slide-in-from-bottom-4 duration-700">
        <p className="text-sm font-medium tracking-[0.2em] text-accent uppercase">{s.kicker}</p>
        <h1 className="text-5xl leading-tight font-semibold tracking-tight md:text-7xl">{s.title}</h1>
        <p className="mx-auto max-w-2xl text-lg text-muted-foreground md:text-2xl">{s.body}</p>
      </section>
      <div className="absolute bottom-8 left-1/2 flex -translate-x-1/2 gap-2" aria-hidden="true">
        {SLIDES.map((_, k) => (
          <span key={k} className={`h-1.5 rounded-full transition-all duration-500 ${k === i ? "w-10 bg-accent" : "w-4 bg-raised"}`} />
        ))}
      </div>
    </main>
  )
}
