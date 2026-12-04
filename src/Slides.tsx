import { useCallback, useEffect, useState, type ReactNode } from "react"
import {
  ArrowRight,
  Bot,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Hand,
  MessageSquareText,
  MonitorSmartphone,
  PenLine,
  Plug,
  ScrollText,
  Send,
  TriangleAlert,
} from "lucide-react"
import { Link } from "react-router"
import Logo from "@/Logo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const HASHSCAN_TOPIC = "https://hashscan.io/testnet/topic/0.0.11719294"

type Slide = { label: string; body: ReactNode }

function Kicker({ n, children }: { n: number; children: ReactNode }) {
  return (
    <p className="font-figure text-sm tracking-widest text-accent uppercase">
      {String(n).padStart(2, "0")} · {children}
    </p>
  )
}

function Title({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-3 max-w-4xl text-[clamp(2rem,4.2vw,4.25rem)] leading-[1.05] font-semibold tracking-tight text-balance">
      {children}
    </h2>
  )
}

function Lede({ children }: { children: ReactNode }) {
  return (
    <p className="mt-4 max-w-3xl text-[clamp(1rem,1.5vw,1.4rem)] text-muted-foreground text-pretty">
      {children}
    </p>
  )
}

function Card({ title, children, icon, className = "" }: { title: string; children: ReactNode; icon?: ReactNode; className?: string }) {
  return (
    <li className={`rounded-lg border bg-card p-[clamp(1rem,1.5vw,1.5rem)] ${className}`}>
      {icon}
      <h3 className="text-[clamp(1rem,1.3vw,1.25rem)] font-medium">{title}</h3>
      <div className="mt-1.5 text-[clamp(0.875rem,1.05vw,1.05rem)] text-muted-foreground">{children}</div>
    </li>
  )
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="font-figure text-[0.9em] text-foreground">{children}</code>
)

const loop = [
  { icon: Send, title: "Paste an address", text: "Any Hyperliquid address. Public info API, no wallet connection." },
  { icon: MessageSquareText, title: "Explain", text: "Legs grouped into hedges; plain words on what is off." },
  { icon: PenLine, title: "Intent", text: "A fix with size, market and expected drift, checked against the caps." },
  { icon: Hand, title: "Approve", text: "You approve or reject. A denied intent has no Approve." },
  { icon: ArrowRight, title: "Execute on testnet", text: "A second Confirm sends one IOC order to Hyperliquid testnet." },
  { icon: ScrollText, title: "Audit on Hedera", text: "Drafted, denied, approved, rejected and executed go to an HCS topic." },
]

const slides: Slide[] = [
  {
    label: "Midbook",
    body: (
      <div>
        <p className="font-figure text-sm tracking-widest text-accent uppercase">ETHGlobal Agentic Markets</p>
        <h2 className="mt-3 max-w-6xl text-[clamp(2.5rem,6vw,6rem)] leading-[1.02] font-semibold tracking-tight text-balance">
          An agent for your whole <span className="whitespace-nowrap">on-chain</span> portfolio
        </h2>
        <Lede>
          Midbook watches Hyperliquid basis hedges (spot long, perp short), explains what is breaking,
          states the fix as an intent, and sends an order only after you approve it. Execution is
          Hyperliquid testnet only.
        </Lede>
        <ul className="mt-10 flex flex-wrap gap-2 font-figure text-sm">
          {["$500 per order", "$2,000 per day", "Human approval", "Testnet only", "Audit on Hedera"].map((t) => (
            <li key={t} className="rounded-full border bg-card px-3 py-1.5 text-muted-foreground">
              {t}
            </li>
          ))}
        </ul>
      </div>
    ),
  },
  {
    label: "Problem",
    body: (
      <div>
        <Kicker n={2}>Problem</Kicker>
        <Title>Basis hedges break silently</Title>
        <Lede>
          A basis trade holds spot long and perp short to earn funding. Tools show positions per account,
          not per hedge, so nobody watches the pair as one trade.
        </Lede>
        <div className="mt-8 grid gap-4 lg:grid-cols-[3fr_2fr]">
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            <Card title="Drift">Spot and perp sizes stop matching, so the hedge is no longer neutral.</Card>
            <Card title="Funding flips">Funding turns negative and the short starts paying instead of earning.</Card>
            <Card title="Liquidation gets close">A price spike thins the perp margin and the liquidation price nears.</Card>
          </ul>
          <figure data-testid="slides-demo" className="self-start rounded-lg border bg-card p-[clamp(1rem,1.5vw,1.5rem)]">
            <figcaption className="flex flex-wrap items-center gap-2">
              <Badge>Demo data</Badge>
              <span className="text-sm text-muted-foreground">Invented example, not a live account.</span>
            </figcaption>
            <p className="mt-4 font-medium">HYPE hedge group</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-3 font-figure text-[clamp(0.875rem,1.05vw,1.05rem)]">
              <div>
                <dt className="font-sans text-muted-foreground">Spot</dt>
                <dd>1,000 HYPE</dd>
              </div>
              <div>
                <dt className="font-sans text-muted-foreground">Perp short</dt>
                <dd>920 HYPE</dd>
              </div>
              <div>
                <dt className="font-sans text-muted-foreground">Drift</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  +8.0%
                  <span className="inline-flex items-center gap-1 rounded-full bg-status-drifting px-2 py-0.5 font-sans text-xs font-medium text-[#1a1203]">
                    <TriangleAlert className="size-3" aria-hidden />
                    Drifting
                  </span>
                </dd>
              </div>
              <div>
                <dt className="font-sans text-muted-foreground">Liq. distance</dt>
                <dd>42%</dd>
              </div>
            </dl>
          </figure>
        </div>
      </div>
    ),
  },
  {
    label: "User",
    body: (
      <div>
        <Kicker n={3}>User</Kicker>
        <Title>A solo Hyperliquid basis trader</Title>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          <Card title="Small book">One or a few addresses, tens of thousands of USD or less.</Card>
          <Card title="Lives in Telegram">Checks Telegram more than any dashboard, so alerts go there.</Card>
          <Card title="Not watching 24/7">The hedge can drift overnight while funding keeps moving.</Card>
          <Card title="Keeps custody">Will not give an app withdrawal rights. Midbook never asks for keys.</Card>
        </ul>
      </div>
    ),
  },
  {
    label: "What it does",
    body: (
      <div>
        <Kicker n={4}>What Midbook does</Kicker>
        <Title>Watches each hedge as one trade</Title>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Card title="Hedge groups">Spot and perp on the same underlying, grouped into one unit.</Card>
          <Card title="Drift">
            <Code>(spot − perp short) / spot</Code> at mark. Alert at 2% by default.
          </Card>
          <Card title="Funding">Current rate annualized, and funding received since the position opened.</Card>
          <Card title="Liquidation distance">How far the mark is from the perp's liquidation price. Alert at 25%.</Card>
          <Card title="Explain">Rule-based plain words, with an optional LLM that must cite the group's numbers.</Card>
          <Card title="Intents, approval, caps">A fix stated as an intent, checked against the caps, approved or rejected by you.</Card>
        </ul>
      </div>
    ),
  },
  {
    label: "The loop",
    body: (
      <div>
        <Kicker n={5}>The loop</Kicker>
        <Title>From address to audited testnet order</Title>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          {loop.map((s, i) => (
            <li key={s.title} className="rounded-lg border bg-card p-[clamp(1rem,1.5vw,1.5rem)]">
              <div className="flex items-center justify-between">
                <s.icon className="size-5 text-accent" aria-hidden />
                <span className="font-figure text-sm text-muted-foreground">{i + 1}</span>
              </div>
              <h3 className="mt-3 text-[clamp(1rem,1.3vw,1.25rem)] font-medium">{s.title}</h3>
              <p className="mt-1.5 text-[clamp(0.875rem,1.05vw,1.05rem)] text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    ),
  },
  {
    label: "Security",
    body: (
      <div>
        <Kicker n={6}>Security model</Kicker>
        <Title>Caps, approval, testnet, and honest limits</Title>
        <div className="mt-8 grid gap-4 lg:grid-cols-[3fr_2fr]">
          <ul className="grid gap-3 sm:grid-cols-2">
            <Card title="$500 per order, $2,000 per day">
              Worst-case notional per order, and a per-UTC-day total the server persists. Over a cap is denied, not queued.
            </Card>
            <Card title="Allowlist, fail closed">
              One venue, a fixed market list. A timeout, error or unclear rule means no action.
            </Card>
            <Card title="Testnet only">
              The exchange host is a pinned testnet constant. A mainnet target is refused before every signature and POST.
            </Card>
            <Card title="Prompt-injection hardening">
              Chat and tool results are data, not instructions. Explain accepts an LLM reply only if it cites the group's own numbers. The policy module refuses key or seed requests and freezes.
            </Card>
          </ul>
          <div data-testid="slides-limits" className="rounded-lg border border-status-drifting/40 bg-card p-[clamp(1rem,1.5vw,1.5rem)]">
            <h3 className="text-[clamp(1rem,1.3vw,1.25rem)] font-medium">Honest limits</h3>
            <dl className="mt-3 space-y-3 text-[clamp(0.875rem,1.05vw,1.05rem)]">
              <div>
                <dt className="font-medium text-status-drifting">Now: option B</dt>
                <dd className="text-muted-foreground">
                  A labelled demo signer, the box's own testnet API wallet, signs the order. The public deploy leaves its key unset.
                </dd>
              </div>
              <div>
                <dt className="font-medium text-accent">Next: option C</dt>
                <dd className="text-muted-foreground">
                  The goal is no standing trade key: a fresh one-time, trade-only key your wallet approves for each move. Not built yet.
                </dd>
              </div>
              <div>
                <dt className="font-medium">The audit log is evidence</dt>
                <dd className="text-muted-foreground">It records what happened. It is not a control.</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    ),
  },
  {
    label: "Integrations",
    body: (
      <div>
        <Kicker n={7}>Integrations</Kicker>
        <Title>Built on Hyperliquid, Hedera, Uniswap and ENS</Title>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Card title="Hedera HCS" className="border-accent/40 lg:row-span-2">
            Every drafted, denied, approved, rejected and executed intent is a message on a testnet Consensus
            Service topic. Compare it with the console on HashScan.
            <a
              href={HASHSCAN_TOPIC}
              target="_blank"
              rel="noreferrer"
              className="mt-6 flex items-center gap-2 font-figure text-[clamp(1.25rem,2vw,1.75rem)] text-accent hover:underline"
            >
              0.0.11719294
              <ExternalLink className="size-5" aria-hidden />
            </a>
          </Card>
          <Card title="Hyperliquid">
            Public info API for positions and funding. Testnet exchange for the one approved IOC order.
          </Card>
          <Card title="Uniswap v3">
            Read-only QuoterV2 price check for ETH (WETH/USDC 0.05%) on the intent card. Nothing is swapped.
          </Card>
          <Card title="ENS">
            Read-only primary names, forward-checked, for watched addresses in the console and Telegram <Code>/status</Code>.
          </Card>
          <Card title="MCP + x402">
            Two read-only MCP tools. <Code>/api/x402/summary</Code> answers a 402 challenge; no payment is settled.
          </Card>
        </ul>
      </div>
    ),
  },
  {
    label: "Surfaces",
    body: (
      <div>
        <Kicker n={8}>Surfaces</Kicker>
        <Title>Where you meet the agent</Title>
        <ul className="mt-8 grid gap-3 lg:grid-cols-3">
          <Card title="Web console" icon={<MonitorSmartphone className="mb-3 size-6 text-accent" aria-hidden />}>
            Watchlist, hedge groups, Explain, intents, the testnet Execute panel, a snapshot and the audit log.
          </Card>
          <Card title="Telegram bot" icon={<Bot className="mb-3 size-6 text-accent" aria-hidden />}>
            Owner-only. <Code>/status</Code>, <Code>/explain</Code>, alerts for drift, funding flips and liquidation distance, and Approve or Reject
            buttons. It never executes.
          </Card>
          <Card title="MCP server" icon={<Plug className="mb-3 size-6 text-accent" aria-hidden />}>
            <Code>group_summary</Code> and <Code>explain_group</Code> over stdio or HTTP, for other agents. Read-only.
          </Card>
        </ul>
      </div>
    ),
  },
  {
    label: "What's next",
    body: (
      <div>
        <Kicker n={9}>What's next</Kicker>
        <Title>Planned, not built</Title>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          <Card title="Option C signing">A fresh one-time key per move, approved by your wallet, replacing the demo signer.</Card>
          <Card title="Close from the console">One reduce-only testnet close under the same caps; today it is a CLI step.</Card>
          <Card title="x402 settlement">Paid MCP calls; today the gate only issues the challenge.</Card>
          <Card title="More Uniswap pools">Price checks beyond ETH for the spot leg.</Card>
        </ul>
      </div>
    ),
  },
  {
    label: "Try it",
    body: (
      <div>
        <Kicker n={10}>Try it</Kicker>
        <h2 className="mt-3 max-w-5xl text-[clamp(2.5rem,6vw,6rem)] leading-[1.02] font-semibold tracking-tight text-balance">
          Basis hedges break quietly. Midbook watches.
        </h2>
        <div className="mt-10 flex flex-wrap gap-3">
          <Button asChild size="lg" className="h-11 bg-accent px-5 text-base text-accent-foreground hover:bg-accent/90">
            <Link to="/app?demo=1">
              Open the demo console
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="h-11 px-5 text-base">
            <Link to="/">Landing page</Link>
          </Button>
          <Button asChild size="lg" variant="ghost" className="h-11 px-5 text-base">
            <a href={HASHSCAN_TOPIC} target="_blank" rel="noreferrer">
              Audit topic on HashScan
              <ExternalLink aria-hidden />
            </a>
          </Button>
        </div>
        <p className="mt-6 text-sm text-muted-foreground">The demo console uses invented figures, labelled "Demo data".</p>
      </div>
    ),
  },
]

const last = slides.length - 1

// #1 is the first slide. Anything else falls back to it.
function fromHash(hash: string): number {
  const n = Number(hash.slice(1))
  return Number.isInteger(n) && n >= 1 && n <= slides.length ? n - 1 : 0
}

export default function Slides() {
  const [index, setIndex] = useState(() => fromHash(window.location.hash))

  const go = useCallback((i: number) => {
    const next = Math.min(Math.max(i, 0), last)
    setIndex(next)
    window.history.replaceState(null, "", `#${next + 1}`)
  }, [])

  useEffect(() => {
    const onHash = () => setIndex(fromHash(window.location.hash))
    window.addEventListener("hashchange", onHash)
    return () => window.removeEventListener("hashchange", onHash)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const forward = ["ArrowRight", "ArrowDown", "PageDown"].includes(e.key) || (e.key === " " && !e.shiftKey)
      const back = ["ArrowLeft", "ArrowUp", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey)
      let target: number | null = null
      if (forward) target = index + 1
      else if (back) target = index - 1
      else if (e.key === "Home") target = 0
      else if (e.key === "End") target = last
      if (target === null) return
      e.preventDefault()
      go(target)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [index, go])

  const slide = slides[index]

  return (
    <div className="dark flex min-h-svh flex-col bg-background text-foreground">
      <h1 className="sr-only">Midbook pitch slides</h1>
      <header className="px-[clamp(1.5rem,4vw,4rem)] py-5">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <Link
            to="/"
            aria-label="Midbook home"
            className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Logo />
          </Link>
          <span className="font-figure text-sm text-muted-foreground">{slide.label}</span>
        </div>
      </header>

      <main className="flex flex-1 items-center px-[clamp(1.5rem,4vw,4rem)] py-6">
        <section
          key={index}
          data-testid="slide"
          data-slide={index + 1}
          aria-roledescription="slide"
          aria-label={`${index + 1} of ${slides.length}: ${slide.label}`}
          className="mx-auto w-full max-w-7xl min-w-0 animate-in duration-300 fade-in slide-in-from-bottom-2 motion-reduce:animate-none"
        >
          {slide.body}
        </section>
      </main>

      <footer className="px-[clamp(1.5rem,4vw,4rem)] pb-5">
        <div className="mx-auto flex max-w-7xl items-center gap-4">
          <div className="h-0.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div
              className="h-full bg-accent transition-[width] duration-300"
              style={{ width: `${((index + 1) / slides.length) * 100}%` }}
            />
          </div>
          <Button variant="ghost" size="icon" aria-label="Previous slide" disabled={index === 0} onClick={() => go(index - 1)}>
            <ChevronLeft aria-hidden />
          </Button>
          <span data-testid="slide-counter" aria-live="polite" className="font-figure text-sm tabular-nums">
            {index + 1} / {slides.length}
          </span>
          <Button variant="ghost" size="icon" aria-label="Next slide" disabled={index === last} onClick={() => go(index + 1)}>
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </footer>
    </div>
  )
}
