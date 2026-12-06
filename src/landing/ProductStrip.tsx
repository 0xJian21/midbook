import chat from "@/assets/shots/chat.jpg"
import fill from "@/assets/shots/fill.jpg"
import lp from "@/assets/shots/lp.jpg"
import permissions from "@/assets/shots/permissions.jpg"
import positions from "@/assets/shots/positions.jpg"
import receipt from "@/assets/shots/receipt.jpg"

// A moving strip of real Midbook screens, taken from the app against live data.
const SHOTS = [
  { src: chat, label: "Chat: it reads your positions, then answers" },
  { src: positions, label: "Portfolio: every wallet in your book" },
  { src: fill, label: "Hedge: perp plus prediction market, filled on testnet" },
  { src: lp, label: "LP and margin: hedge a Uniswap position" },
  { src: receipt, label: "Receipts on Hedera, verified" },
  { src: permissions, label: "Permissions: your caps, one approval per order" },
]

export function ProductStrip() {
  return (
    <section aria-label="Inside Midbook" className="l-section l-strip overflow-hidden border-y border-white/[0.07] py-10" data-testid="product-strip">
      <p className="l-kicker mx-auto max-w-[1240px] px-6 sm:px-10">Inside Midbook</p>
      <div className="l-marquee mt-6">
        <ul className="l-marquee-track">
          {[...SHOTS, ...SHOTS].map((s, i) => (
            <li key={i} aria-hidden={i >= SHOTS.length ? true : undefined} className="w-[300px] shrink-0 sm:w-[420px]">
              <img src={s.src} alt={i < SHOTS.length ? s.label : ""} loading="lazy" className="aspect-[1.6] w-full rounded-xl border border-white/10 object-cover object-top shadow-2xl" />
              <p className="mt-2.5 text-sm text-[#8b99ae]">{s.label}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
