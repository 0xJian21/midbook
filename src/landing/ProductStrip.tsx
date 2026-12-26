import approval from "@/assets/shots/approval.jpg"
import chat from "@/assets/shots/chat.jpg"
import linkmap from "@/assets/shots/linkmap.jpg"
import permissions from "@/assets/shots/permissions.jpg"
import positions from "@/assets/shots/positions.jpg"

// A moving strip of Midbook screens, taken from the app on the demo book.
const SHOTS = [
  { src: positions, label: "Portfolio: hedge groups, drift and margin in one strip" },
  { src: linkmap, label: "Link map: drag a leg onto what it hedges" },
  { src: chat, label: "Chat: it reads your positions, then answers" },
  { src: approval, label: "Approval: one single-use key, in the app or Telegram" },
  { src: permissions, label: "Permissions: your caps and allowed coins" },
]

export function ProductStrip() {
  return (
    <section aria-label="Inside Midbook" className="l-section l-strip overflow-hidden border-y border-white/[0.07] py-10" data-testid="product-strip">
      <p className="l-kicker mx-auto max-w-[1240px] px-6 sm:px-10">Inside Midbook</p>
      <div className="l-marquee mt-6">
        <ul className="l-marquee-track">
          {[...SHOTS, ...SHOTS].map((s, i) => (
            <li key={i} aria-hidden={i >= SHOTS.length ? true : undefined} className="w-[82vw] shrink-0 sm:w-[420px]">
              <img src={s.src} alt={i < SHOTS.length ? s.label : ""} loading="lazy" className="aspect-[1.6] w-full rounded-xl border border-white/10 object-cover object-top shadow-2xl" />
              {/* The picture's alt text already says this. */}
              <p aria-hidden="true" className="mt-2.5 text-sm text-[#8B99AE]">{s.label}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
