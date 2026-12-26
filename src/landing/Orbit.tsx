import type { CSSProperties } from "react"
import mascot from "@/assets/midbook-mascot-idle.svg"
import { BrandMark } from "@/BrandMark"

// Venues orbit the mascot, each with the same mark as the partner strip.
type Chip = { id: string; name: string; angle: number; live?: boolean; add?: boolean }

const RINGS: { r: number; dur: string; dir: "normal" | "reverse"; chips: Chip[]; dots: number[] }[] = [
  {
    r: 0.2,
    dur: "110s",
    dir: "normal",
    chips: [],
    dots: [80, 260],
  },
  {
    r: 0.3,
    dur: "150s",
    dir: "reverse",
    // All four on one ring, spaced evenly, so no chip crosses the copy beside the orbit.
    chips: [
      { id: "hyperliquid", name: "Hyperliquid", angle: -18, live: true },
      { id: "uniswap", name: "Uniswap", angle: 72 },
      { id: "polymarket", name: "Polymarket", angle: 162 },
      { id: "ens", name: "ENS", angle: 252 },
    ],
    dots: [120, 340],
  },
  {
    r: 0.42,
    dur: "200s",
    dir: "normal",
    chips: [],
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
                  {c.add ? <span className="orbit-mono">+</span> : <BrandMark id={c.id} className="size-5 rounded-md" />}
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
          decoding="sync" // It is the largest paint: decoded with the first frame, not after it.
          data-testid="hero-mascot"
        />
      </div>
    </>
  )
}
