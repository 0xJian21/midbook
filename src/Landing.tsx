import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { ArrowRight, ArrowUpRight, Ban, KeyRound, Lock, ShieldCheck } from "lucide-react"
import { Link } from "react-router"
import Logo from "@/Logo"
import { Orbit } from "@/landing/Orbit"
import { ChatMock, ConnectorsMock, FlowMock, NewsMock, SignalsMock } from "@/landing/Mocks"
import { HedgeDemo } from "@/landing/HedgeDemo"
import { BrandMark } from "@/BrandMark"
import "@/landing/landing.css"

// The landing doubles as the presentation: one idea per screen, and PageDown, Space or the
// arrow keys move between sections (each has a hash anchor).
const SECTIONS = [
  { id: "top", label: "Midbook" },
  { id: "connect", label: "Connect" },
  { id: "ask", label: "Ask" },
  { id: "approve", label: "Approve" },
  { id: "news", label: "News" },
  { id: "signals", label: "Signals" },
  { id: "hedge", label: "Hedge" },
  { id: "trust", label: "Trust" },
] as const

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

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
  children,
}: {
  id: string
  index: number
  kicker: string
  title: string
  sub: ReactNode
  layout?: "split" | "flip" | "stack"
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
          <p className={`l-sub max-w-[44ch] ${stack ? "mt-5 lg:mt-0" : "mt-5"}`} data-reveal style={d(160)}>
            {sub}
          </p>
        </header>
        <div className={`l-glow ${layout === "flip" ? "lg:order-1" : ""}`}>{children}</div>
      </div>
    </section>
  )
}

const TRUST = [
  { icon: KeyRound, title: "One approval per action", text: "Single-use, scoped to one intent, expires in 10 minutes." },
  { icon: Lock, title: "Never asks for your keys", text: "Read-only by default. No seed phrases, no wallet keys." },
  { icon: Ban, title: "Can't withdraw", text: "Midbook only builds order and cancel actions." },
  { icon: ShieldCheck, title: "Mainnet blocked in code", text: "Testnet only, $500 per order, $2,000 per day." },
]

const INTEGRATIONS = [
  { id: "hyperliquid", name: "Hyperliquid" },
  { id: "uniswap", name: "Uniswap" },
  { id: "hedera", name: "Hedera" },
  { id: "ens", name: "ENS" },
  { id: "polymarket", name: "Polymarket" },
  { id: "telegram", name: "Telegram" },
  { id: "x402", name: "x402" },
  { id: "mcp", name: "MCP" },
]

// The strip under the hero: what Midbook reads, writes to or speaks.
function Integrations() {
  return (
    <div className="relative z-10 border-t border-white/[0.07] bg-[#060a14]/60 backdrop-blur-sm" data-testid="integrations">
      <ul className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-center gap-x-8 gap-y-3 px-6 py-5 sm:px-10 lg:justify-between">
        {INTEGRATIONS.map((x) => (
          <li key={x.id} className="flex items-center gap-2 text-sm text-[#b4c0d4]">
            <BrandMark id={x.id} className="size-6" />
            {x.name}
          </li>
        ))}
      </ul>
    </div>
  )
}

const linkFocus = "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[#6e8bff]"

export default function Landing() {
  const active = usePresenter()
  const [motion] = useState(() => !reducedMotion())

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
            className="rounded-full bg-[#e8eef6] px-4 py-2 text-sm font-medium text-[#0b1020] outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-[#6e8bff]"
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
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#060a14] via-[#060a14]/70 to-transparent"
          />
          <div className="relative z-10 mx-auto mt-auto w-full max-w-[1320px] px-6 pb-10 sm:px-10 sm:pb-14 lg:my-auto lg:pb-0">
            <div className="lg:max-w-[560px]">
              <h1 id="hero-title" className="l-display hero-rise text-[clamp(2.6rem,1rem+4.4vw,4.9rem)]">
                An agent for your whole <span className="whitespace-nowrap">on-chain</span> portfolio.
              </h1>
              <div className="hero-rise mt-6" style={d(120)}>
                <p className="l-sub max-w-[40ch]">
                  Connect wallets and venues. Midbook reads them, explains what changed, and drafts every action for you to approve with a single-use, expiring approval.
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link
                    to="/app"
                    data-testid="cta-app"
                    className="inline-flex h-12 items-center gap-2 rounded-full bg-[#e8eef6] px-6 font-medium text-[#0b1020] outline-none transition-transform hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-[#6e8bff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#060a14]"
                  >
                    Open the console
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </Link>
                  <Link
                    to="/app?demo=1"
                    data-testid="cta-demo"
                    className="inline-flex h-12 items-center rounded-full border border-white/15 bg-white/[0.04] px-6 font-medium outline-none hover:bg-white/[0.08] focus-visible:ring-2 focus-visible:ring-[#6e8bff]"
                  >
                    Try demo
                  </Link>
                </div>
              </div>
            </div>
          </div>
          <Integrations />
        </section>

        <Section
          id="connect"
          index={1}
          kicker="Connect"
          title="Connect wallets and venues."
          sub="Hyperliquid is the first connector. The agent reads everything and holds nothing."
        >
          <ConnectorsMock />
        </Section>

        <Section
          id="ask"
          index={2}
          kicker="Ask"
          layout="flip"
          title="Ask in plain words."
          sub="It shows its work: drift, PnL and funding, explained from your own numbers."
        >
          <ChatMock />
        </Section>

        <Section
          id="approve"
          index={3}
          kicker="Approve"
          layout="stack"
          title="Every action is an intent you approve once."
          sub={
            <>
              Caps checked, a single-use approval, a testnet fill and a Hedera audit entry.{" "}
              <span className="text-[#74829a]">Today a labelled demo signer places the testnet order.</span>
            </>
          }
        >
          <FlowMock />
        </Section>

        <Section
          id="news"
          index={4}
          kicker="News"
          title="The news, read against your book."
          sub="Attach a story from an allowlisted outlet. Midbook cites it in the answer and quotes it in the intent's why, so you can see what moved the call."
        >
          <NewsMock />
        </Section>

        <Section
          id="signals"
          index={5}
          kicker="Signals"
          title="News and markets, turned into suggestions."
          sub="Polymarket trends and the sources you attach, read against your positions. Preview."
        >
          <SignalsMock />
        </Section>

        <Section
          id="hedge"
          index={6}
          kicker="Hedge in prediction market"
          layout="flip"
          title="Hedge a perp with a prediction market."
          sub="Pick Long or Short, pick a question, and see when the hedge pays. The perp leg runs on testnet through the same approval. The Polymarket leg is preview only."
        >
          <HedgeDemo />
        </Section>

        <section id="trust" data-testid="trust" aria-labelledby="trust-title" className="l-section">
          <div className="mx-auto w-full max-w-[1240px] px-6 py-20 sm:px-10 lg:py-32">
            <p className="l-kicker" data-reveal>
              Trust
            </p>
            <h2 id="trust-title" className="l-h2 mt-4 max-w-[16ch]" data-reveal style={d(80)}>
              Nothing moves without your yes.
            </h2>
            <ul className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0">
              {TRUST.map((t, i) => (
                <li key={t.title} className="lg:border-l lg:border-white/10 lg:px-8 lg:first:border-l-0 lg:first:pl-0" data-reveal style={d(160 + i * 90)}>
                  <t.icon className="size-6 text-[#2dd4a7]" aria-hidden="true" />
                  <h3 className="mt-4 text-xl font-semibold tracking-tight">{t.title}</h3>
                  <p className="mt-2 text-[#8b99ae]">{t.text}</p>
                </li>
              ))}
            </ul>
            <p className="mt-14 max-w-[70ch] text-sm text-[#74829a]" data-reveal style={d(500)}>
              Testnet demo: a labelled demo signer places the order after your approval (option B). A per-action key approved by your own wallet (option C) is not built yet.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.07]" data-testid="footer">
        <div className="mx-auto max-w-[1240px] px-6 py-14 text-[#8b99ae] sm:px-10">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-3">
              <Logo />
              <p className="text-[#e8eef6]">Born at ETHGlobal Agentic Markets 2026</p>
            </div>
            <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-2 text-[#e8eef6]">
              <a href="#approve" className={`hover:text-white ${linkFocus}`}>
                How it works
              </a>
              <a href="#trust" className={`hover:text-white ${linkFocus}`}>
                Security
              </a>
              <Link to="/app" className={`hover:text-white ${linkFocus}`}>
                Try Midbook
              </Link>
              <Link to="/app?demo=1" className={`hover:text-white ${linkFocus}`}>
                Demo
              </Link>
            </nav>
          </div>
          <div className="mt-10 grid gap-10 border-t border-dotted border-white/15 pt-10 sm:grid-cols-2 lg:grid-cols-[1fr_2fr]">
            <div>
              <p className="l-kicker">Built by</p>
              <a href="https://github.com/0xJian21" className={`mt-4 inline-flex items-center gap-1 text-xl text-[#e8eef6] hover:text-white ${linkFocus}`}>
                0xJian21 <ArrowUpRight className="size-4" aria-hidden="true" />
              </a>
              <p className="mt-3 text-sm">
                Code on{" "}
                <a href="https://github.com/0xJian21/midbook" className={`underline underline-offset-4 hover:text-[#e8eef6] ${linkFocus}`}>
                  GitHub
                </a>
              </p>
            </div>
            <div>
              <p className="l-kicker">Built on</p>
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-3" data-testid="built-on">
                {INTEGRATIONS.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 text-[#e8eef6]">
                    <BrandMark id={x.id} className="size-6" />
                    {x.name}
                  </li>
                ))}
              </ul>
              <p className="mt-4 max-w-[52ch] text-sm">Thank you to these teams for the ground this stands on.</p>
            </div>
          </div>
          <p className="mt-12 text-sm">
            Hyperliquid testnet · not audited · reads public data, executes only on testnet, mainnet blocked in code · not affiliated with the projects above
          </p>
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
