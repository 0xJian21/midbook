// A monochrome token glyph on a raised disc: no coloured fills, so token marks never compete with status colours.
const GLYPH: Record<string, string> = { BTC: "₿", ETH: "Ξ", SOL: "◎", HYPE: "H" }

export function TokenIcon({ coin, className = "size-5" }: { coin: string; className?: string }) {
  const glyph = GLYPH[coin] ?? coin.slice(0, 3)
  return (
    <span
      aria-hidden="true"
      className={`${className} grid shrink-0 place-items-center rounded-full bg-raised font-figure text-[10px] leading-none font-semibold text-long`}
    >
      {glyph}
    </span>
  )
}
