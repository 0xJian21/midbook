import { useEffect, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react"
import { warmDemoWallet } from "@/lib/historyCache"
import { loadConsole } from "@/loadConsole"
import { ArrowRight, KeyRound, Lock, Send, ShieldCheck } from "lucide-react"
import { Link } from "react-router"
import Logo from "@/Logo"
import { Orbit } from "@/landing/Orbit"
import { AskFlow, ConnectFlow, LiveNews, LiveSignals } from "@/landing/Live"
import { HedgeBuilder } from "@/landing/HedgeBuilder"
import { BrandMark } from "@/BrandMark"
import { ProductStrip } from "@/landing/ProductStrip"
import linkmapShot from "@/assets/shots/linkmap.jpg"
import positionsShot from "@/assets/shots/positions.jpg"
import "@/landing/landing.css"

// The landing doubles as the presentation: one idea per screen, and PageDown, Space or the
// arrow keys move between sections (each has a hash anchor).
const SECTIONS = [
  { id: "top", label: "Midbook" },
  { id: "connect", label: "Connect" },
  { id: "map", label: "Link map" },
  { id: "ask", label: "Ask" },
  { id: "news", label: "News" },
  { id: "signals", label: "Signals" },
  { id: "hedge", label: "Hedge" },
  { id: "trust", label: "Trust" },
] as const

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

const noSubscription = () => () => {}

function sectionEls() {
  return SECTIONS.map((s) => document.getElementById(s.id)).filter((el): el is HTMLElement => el !== null)
}

// The section that holds the upper part of the viewport.
function currentIndex(els: HTMLElement[]) {
  let index = 0
  els.forEach((el, i) => {
    if (el.getBoundingClientRect().top <= window.innerHeight * 0.35) index = i
  })
  return index
}

// The section a smooth scroll is heading to, so quick key presses step from there, not from mid-scroll.
let heading: number | null = null

function goTo(index: number) {
  const els = sectionEls()
  heading = Math.max(0, Math.min(els.length - 1, index))
  const el = els[heading]
  el.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" })
  history.replaceState(null, "", `#${el.id}`)
}

function usePresenter() {
  const [active, setActive] = useState<string>("top")

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const target = e.target as HTMLElement
      if (target.closest("input, textarea, select, [contenteditable='true']")) return
      let step: number
      switch (e.key) {
        case "PageDown":
        case "ArrowDown":
        case "ArrowRight":
          step = 1
          break
        case "PageUp":
        case "ArrowUp":
        case "ArrowLeft":
          step = -1
          break
        case " ":
          // Space on a focused link, button or summary keeps its native action.
          if (target.closest("a, button, summary")) return
          step = e.shiftKey ? -1 : 1
          break
        case "Home":
          step = -SECTIONS.length
          break
        case "End":
          step = SECTIONS.length
          break
        default:
          return
      }
      e.preventDefault()
      const els = sectionEls()
      const index = heading ?? currentIndex(els)
      // A section taller than the screen (phones) is paged through before moving on.
      const rect = els[index].getBoundingClientRect()
      if (step === 1 && rect.bottom > window.innerHeight + 24) {
        window.scrollBy({ top: window.innerHeight * 0.85, behavior: reducedMotion() ? "auto" : "smooth" })
        return
      }
      goTo(index + step)
    }
    const onScrollEnd = () => {
      heading = null
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("scrollend", onScrollEnd)

    const els = sectionEls()
    const fromHash = els.find((el) => `#${el.id}` === window.location.hash)
    if (fromHash && fromHash.id !== "top") fromHash.scrollIntoView({ block: "start" })

    // Reveal each section once it enters the viewport; track the one in the middle for the dots.
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in")
            reveal.unobserve(entry.target)
          }
        }
      },
      { threshold: 0.18 },
    )
    const middle = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id)
      },
      { rootMargin: "-45% 0px -45% 0px" },
    )
    for (const el of els) {
      reveal.observe(el)
      middle.observe(el)
    }
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("scrollend", onScrollEnd)
      reveal.disconnect()
      middle.disconnect()
    }
  }, [])

  return active
}

function Section({
  id,
  index,
  kicker,
  title,
  sub,
  layout = "split",
  extra,
  children,
}: {
  id: string
  index: number
  kicker: string
  title: string
  sub?: ReactNode
  layout?: "split" | "flip" | "stack"
  // Under the title: a screen from the app.
  extra?: ReactNode
  children: ReactNode
}) {
  const stack = layout === "stack"
  return (
    <section id={id} data-testid={id} aria-labelledby={`${id}-title`} className="l-section">
      <div
        className={`mx-auto grid w-full max-w-[1240px] grid-cols-[minmax(0,1fr)] gap-10 px-6 py-20 sm:px-10 lg:min-h-[100svh] lg:content-center lg:py-24 ${
          stack
            ? "lg:gap-12"
            : layout === "flip"
              ? "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-20"
              : "lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:items-center lg:gap-20"
        }`}
      >
        <header className={`${layout === "flip" ? "lg:order-2" : ""} ${stack ? "lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-end lg:gap-20" : ""}`}>
          <div>
            <p className="l-kicker" data-reveal>
              <span className="text-[#e8eef6]">{String(index).padStart(2, "0")}</span> · {kicker}
            </p>
            <h2 id={`${id}-title`} className="l-h2 mt-4" data-reveal style={d(80)}>
              {title}
            </h2>
          </div>
          {sub && (
            <p className={`l-sub max-w-[44ch] ${stack ? "mt-5 lg:mt-0" : "mt-5"}`} data-reveal style={d(160)}>
              {sub}
            </p>
          )}
          {extra}
        </header>
        <div className={`l-glow ${layout === "flip" ? "lg:order-1" : ""}`}>{children}</div>
      </div>
    </section>
  )
}

const TRUST = [
  { icon: KeyRound, title: "One key per move", text: "Each approved move gets a single-use, trade-only key. It can't withdraw and is discarded after use." },
  { icon: Lock, title: "Never asks for your keys", text: "Read-only by default. No seed phrases, no wallet keys." },
  { icon: ShieldCheck, title: "Caps and an allowlist", text: "Per-order and per-day caps, only the coins you allow. Testnet today." },
  { icon: Send, title: "You approve every move", text: "In the app or Telegram. Nothing moves on its own." },
]

const INTEGRATIONS = [
  { id: "hyperliquid", name: "Hyperliquid", href: "https://app.hyperliquid.xyz" },
  { id: "uniswap", name: "Uniswap", href: "https://app.uniswap.org" },
  { id: "ens", name: "ENS", href: "https://ens.domains" },
  { id: "polymarket", name: "Polymarket", href: "https://polymarket.com" },
]

const FEATURES = [
  { k: "01", title: "Every venue, one chat", text: "Hyperliquid, Polymarket, Uniswap, ENS" },
  { k: "02", title: "Nothing moves without your yes", text: "A single-use approval per action" },
  { k: "03", title: "Hedge with prediction markets", text: "Perp plus Polymarket, priced live" },
]

// The strip under the hero: what Midbook reads, writes to or speaks.
function Integrations() {
  return (
    <div className="relative z-10 border-t border-white/[0.07] bg-[#0B0F14]/60 backdrop-blur-sm" data-testid="integrations">
      <ul className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-center gap-x-8 gap-y-3 px-6 py-5 sm:px-10 lg:justify-between">
        {INTEGRATIONS.map((x) => (
          <li key={x.id}>
            <a href={x.href} target="_blank" rel="noopener noreferrer" className={`flex items-center gap-2.5 text-[15px] font-medium text-[#b4c0d4] hover:text-white ${linkFocus}`}>
              <BrandMark id={x.id} className="size-8 rounded-lg" />
              {x.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}

const linkFocus = "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#6e8bff]"

export default function Landing() {
  useEffect(() => {
    // Fetch the console and the demo wallet's history (megabytes) while the visitor reads, so "Open the app" is
    // instant. Not at once: they would compete with the landing's own fonts and data.
    const id = window.setTimeout(() => {
      warmDemoWallet()
      void loadConsole()
    }, 1500)
    return () => window.clearTimeout(id)
  }, [])
  const active = usePresenter()
  useEffect(() => {
    document.documentElement.classList.add("l-snap")
    return () => document.documentElement.classList.remove("l-snap")
  }, [])
  // The prerendered page cannot know the preference, so it assumes motion and this corrects it on load.
  const motion = useSyncExternalStore(noSubscription, () => !reducedMotion(), () => true)

  return (
    <div className={`landing dark min-h-svh overflow-x-clip ${motion ? "l-reveal" : ""}`}>
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between px-6 py-5 sm:px-10">
          <Link to="/" aria-label="Midbook home" className={linkFocus}>
            <Logo />
          </Link>
          <Link
            to="/app"
            data-testid="header-try"
            className="rounded-full bg-[#6E8BFF] px-4 py-2 text-sm font-medium text-[#0B0F14] outline-none hover:bg-[#8AA1FF] focus-visible:ring-2 focus-visible:ring-[#E8EEF6]"
          >
            Try Midbook
          </Link>
        </div>
      </header>

      <main>
        <section
          id="top"
          data-testid="hero"
          aria-labelledby="hero-title"
          className="l-section relative flex min-h-[100svh] flex-col overflow-clip [--orbit-y:33%] sm:[--orbit-y:38%]"
        >
          <Orbit />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#0B0F14] via-[#0B0F14]/70 to-transparent"
          />
          <div className="relative z-10 mx-auto mt-auto grid w-full max-w-[1320px] gap-10 px-6 pt-24 pb-10 sm:px-10 sm:pb-14 lg:my-auto lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:pt-0 lg:pb-0">
            <div className="lg:max-w-[470px]">
              <a
                href="#map"
                className={`hero-rise inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.05] py-1 pr-3 pl-1 text-sm text-[#B4C0D4] backdrop-blur hover:text-white ${linkFocus}`}
                data-testid="hero-new"
              >
                <span className="rounded-full bg-[#E8EEF6] px-2.5 py-0.5 text-xs font-medium text-[#0B0F14]">New</span>
                Drag to link hedges
              </a>
              <h1 id="hero-title" className="l-display hero-rise mt-5 text-[clamp(2.2rem,1rem+3vw,3.6rem)]" style={d(60)}>
                An agent for your whole <span className="whitespace-nowrap">on-chain</span> portfolio.
              </h1>
              <p className="l-sub hero-rise mt-5 max-w-[38ch]" style={d(120)}>
                It reads every venue, explains what changed, and asks before it moves.
              </p>
              <Link
                to="/app"
                data-testid="cta-app"
                className="hero-rise mt-7 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#6E8BFF] px-6 font-medium text-[#0B0F14] outline-none transition-transform hover:-translate-y-px hover:bg-[#8AA1FF] focus-visible:ring-2 focus-visible:ring-[#E8EEF6] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0F14] sm:w-auto sm:justify-start"
                style={d(180)}
              >
                Try Midbook
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <ul className="space-y-4 text-base lg:space-y-9 lg:text-[length:inherit]" data-testid="hero-features">
              {FEATURES.map((f, i) => (
                <li key={f.k} className="hero-rise max-w-[15rem]" style={d(240 + i * 90)}>
                  <p className="l-mono text-sm text-[#6e8bff]">{f.k}</p>
                  <p className="mt-1 text-xl font-medium tracking-tight">{f.title}</p>
                  <p className="mt-1 text-sm text-[#8b99ae]">{f.text}</p>
                </li>
              ))}
            </ul>
          </div>
          <Integrations />
        </section>

        <ProductStrip />

        <Section
          id="connect"
          index={1}
          kicker="Connect"
          title="Connect your wallets and venues."
          sub="Sign in with email or a wallet. Add any wallet by address or ENS, name it, and it stays read-only."
          extra={
            <img
              src={positionsShot}
              alt="Midbook portfolio: hedge groups and net delta across your wallets"
              loading="lazy"
              className="mt-8 aspect-[1.6] w-full max-w-[460px] rounded-xl border border-white/10 object-cover object-top shadow-2xl"
              data-reveal
              style={d(240)}
              data-testid="connect-shot"
            />
          }
        >
          <ConnectFlow />
        </Section>

        <Section
          id="map"
          index={2}
          kicker="Link map"
          layout="flip"
          title="See what hedges what."
          sub="Every wallet and venue as one map. Drag a leg onto the position it hedges; Midbook previews the fix before you ask."
        >
          <div className="l-panel overflow-hidden rounded-2xl border border-[rgb(139_153_174/0.16)]" data-reveal>
            <img
              src={linkmapShot}
              alt="Midbook link map: wallets and venues as bubbles, with the hedge preview open"
              loading="lazy"
              className="aspect-[1.6] w-full object-cover object-top"
              data-testid="map-shot"
            />
          </div>
        </Section>

        <Section
          id="ask"
          index={3}
          kicker="Ask"
          layout="flip"
          title="Ask. It shows its work, then asks for your yes."
          sub="Each answer lists what it read. Each action names the permission it uses and a key that works once."
        >
          <AskFlow />
        </Section>

        <Section id="news" index={4} kicker="News" title="Today's news, read against your book." sub="Attach stories to the chat. The answer cites them.">
          <LiveNews />
        </Section>

        <Section
          id="signals"
          index={5}
          kicker="Signals"
          layout="flip"
          title="Prices, odds and news, turned into a hedge."
          sub="Live Hyperliquid prices and Polymarket odds. The agent prices the hedge before you ask."
        >
          <LiveSignals />
        </Section>

        <Section id="hedge" index={6} kicker="Hedge" layout="stack" title="Hedge a perp with a prediction market." sub="Pick a coin and a side, add the markets, read the result in dollars.">
          <div className="l-panel p-4 sm:p-5" data-testid="hedge-live" data-reveal>
            <HedgeBuilder />
          </div>
        </Section>

        <section id="trust" data-testid="trust" aria-labelledby="trust-title" className="l-section">
          <div className="mx-auto flex min-h-[100svh] w-full max-w-[1240px] flex-col justify-center px-6 py-20 sm:px-10">
            <p className="l-kicker" data-reveal>
              <span className="text-[#E8EEF6]">07</span> · Trust
            </p>
            <h2 id="trust-title" className="l-h2 mt-4 max-w-[16ch]" data-reveal style={d(80)}>
              Nothing moves without your yes.
            </h2>
            <ul className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
              {TRUST.map((t, i) => (
                <li key={t.title} className="lg:border-l lg:border-white/10 lg:px-8 lg:first:border-l-0 lg:first:pl-0" data-reveal style={d(160 + i * 90)}>
                  <span className="grid size-10 place-items-center rounded-xl bg-[#18253A]">
                    <t.icon className="size-5 text-[#E8EEF6]" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-xl font-semibold tracking-tight">{t.title}</h3>
                  <p className="mt-2 text-[#8b99ae]">{t.text}</p>
                </li>
              ))}
            </ul>

          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.07]" data-testid="footer">
        <div className="mx-auto max-w-[1240px] px-6 py-12 text-[#8b99ae] sm:px-10">
          <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3">
              <Logo />
              <p className="text-[#e8eef6]">An agent for your whole on-chain portfolio</p>
            </div>
            <nav aria-label="Footer" className="flex gap-7 text-[#e8eef6]">
              <a href="#ask" className={`hover:text-white ${linkFocus}`}>
                How it works
              </a>
              <a href="#trust" className={`hover:text-white ${linkFocus}`}>
                Security
              </a>
              <a href="https://github.com/0xJian21/midbook" className={`hover:text-white ${linkFocus}`}>
                GitHub
              </a>
            </nav>
            <p className="text-sm" data-testid="built-on">
              Hyperliquid · Polymarket · Uniswap · ENS
            </p>
          </div>
          <p className="mt-10 border-t border-white/[0.07] pt-6 text-xs">Testnet execution only · not audited · not affiliated with the projects above</p>
        </div>
      </footer>

      <nav aria-label="Sections" className="fixed top-1/2 right-3 z-30 hidden -translate-y-1/2 flex-col lg:flex">
        {SECTIONS.map((s, i) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            aria-label={s.label}
            aria-current={active === s.id ? "true" : undefined}
            onClick={(e) => {
              e.preventDefault()
              goTo(i)
            }}
            className="group grid size-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#6e8bff]"
          >
            <span className="l-dot size-2 rounded-full bg-white/25 group-hover:bg-white/60" />
          </a>
        ))}
      </nav>
    </div>
  )
}
