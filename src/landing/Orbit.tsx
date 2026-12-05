import type { CSSProperties } from "react"
import mascot from "@/assets/midbook-mascot-idle.svg"

// Venues orbit the mascot. Monograms only: no third-party logo files.
type Chip = { mono: string; name: string; angle: number; live?: boolean; add?: boolean }

const RINGS: { r: number; dur: string; dir: "normal" | "reverse"; chips: Chip[]; dots: number[] }[] = [
  {
    r: 0.2,
    dur: "110s",
    dir: "normal",
    chips: [
      { mono: "HL", name: "Hyperliquid", angle: -28, live: true },
      { mono: "UNI", name: "Uniswap", angle: 168 },
    ],
    dots: [80, 260],
  },
  {
    r: 0.3,
    dur: "150s",
    dir: "reverse",
    chips: [
      { mono: "HBAR", name: "Hedera", angle: 25 },
      { mono: "POLY", name: "Polymarket", angle: 205 },
      { mono: "ENS", name: "ENS", angle: 290 },
    ],
    dots: [120, 340],
  },
  {
    r: 0.42,
    dur: "200s",
    dir: "normal",
    chips: [
      { mono: "+", name: "DEX", angle: 318, add: true },
      { mono: "TG", name: "Telegram", angle: 150 },
    ],
    dots: [20, 70, 230],
  },
]

export function Orbit() {
  return (
    <>
      <div className="orbit-field" aria-hidden="true">
      <div className="orbit">
        {RINGS.map((ring, i) => (
          <div
            key={ring.r}
            className="orbit-ring"
            data-ring={i}
            style={{ "--r": ring.r, "--dur": ring.dur, "--dir": ring.dir, "--counter": ring.dir === "normal" ? "reverse" : "normal" } as CSSProperties}
          >
            {ring.dots.map((a) => (
              <span key={a} className="orbit-slot" style={{ "--a": `${a}deg` } as CSSProperties}>
                <span className="orbit-dot" />
              </span>
            ))}
            {ring.chips.map((c) => (
              <span key={c.name} className="orbit-slot" style={{ "--a": `${c.angle}deg` } as CSSProperties}>
                <span className="orbit-chip" data-live={c.live ? "true" : undefined} data-kind={c.add ? "add" : undefined} data-testid="orbit-chip">
                  <span className="orbit-mono">{c.mono}</span>
                  <span className="orbit-name">{c.add ? "Add a DEX" : c.name}</span>
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
      </div>
      <div className="mascot-stage">
        <span className="mascot-glow" aria-hidden="true" />
        <span className="mascot-pulse" aria-hidden="true" />
        <span className="mascot-pulse" aria-hidden="true" />
        <img
          src={mascot}
          alt="The Midbook mascot"
          width={80}
          height={48}
          className="mascot-img"
          fetchPriority="high"
          data-testid="hero-mascot"
        />
      </div>
    </>
  )
}
