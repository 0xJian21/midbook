import btc from "@/assets/tokens/btc.svg"
import eth from "@/assets/tokens/eth.svg"
import sol from "@/assets/tokens/sol.svg"
import { BrandMark } from "@/BrandMark"

// Coin marks: BTC, ETH and SOL are the @web3icons/core 4.0.62 token icons (MIT); HYPE is the Hyperliquid mark.
const ICONS: Record<string, string> = { BTC: btc, ETH: eth, SOL: sol }

export function TokenIcon({ coin, className = "size-5" }: { coin: string; className?: string }) {
  if (coin === "HYPE") return <BrandMark id="hyperliquid" className={`${className} rounded-full`} />
  const src = ICONS[coin]
  if (!src) return <span className={`${className} grid place-items-center rounded-full bg-white/10 text-[9px] font-semibold`}>{coin.slice(0, 3)}</span>
  return <img src={src} alt="" className={`${className} rounded-full`} />
}
