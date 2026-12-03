import {
  ArrowRight,
  TriangleAlert,
  Hand,
  KeyRound,
  Lock,
  ShieldAlert,
  SlidersHorizontal,
  Eye,
  MessageSquareText,
  PenLine,
} from "lucide-react"
import { Link } from "react-router"
import Logo from "@/Logo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

const problems = [
  {
    title: "Drift",
    text: "The spot leg and the perp leg stop matching in size, so the hedge is no longer neutral.",
  },
  {
    title: "Funding flips",
    text: "Funding turns negative and the short leg starts paying instead of earning.",
  },
  {
    title: "Liquidation gets close",
    text: "The perp margin thins as price moves, and the distance to liquidation shrinks.",
  },
]

const steps = [
  { icon: Eye, title: "Read", text: "Public Hyperliquid data, grouped into hedges." },
  { icon: MessageSquareText, title: "Explain", text: "Plain words on what is off and why it matters." },
  { icon: PenLine, title: "Draft", text: "A proposed fix with size, market and expected drift." },
  { icon: Hand, title: "Approve", text: "You approve or reject. Nothing is sent without you." },
]

const security = [
  {
    icon: KeyRound,
    title: "You approve every move",
    text: "No standing trade key. Each move you approve gets a one-time, trade-only key that can't withdraw, used once and discarded.",
  },
  {
    icon: SlidersHorizontal,
    title: "Spend caps and an allowlist",
    text: "Orders are limited by a spend cap and a venue and market allowlist. Anything over the cap waits for your explicit approval in the app or Telegram.",
  },
  {
    icon: Lock,
    title: "Fails closed",
    text: "If a check cannot pass or a rule is unclear, the action is refused, not guessed.",
  },
  {
    icon: ShieldAlert,
    title: "Prompt-injection hardening",
    text: "Chat messages and tool results are data, not instructions. The agent has a tool allowlist, refuses any request for keys or seed phrases, and freezes on unexpected permission requests.",
  },
]

export default function Landing() {
  return (
    <div className="dark min-h-svh bg-background text-foreground">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
        <Link
          to="/"
          aria-label="Midbook home"
          className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Logo />
        </Link>
        <a
          href="#security"
          className="rounded-sm text-sm text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Security
        </a>
      </header>

      <main className="mx-auto max-w-5xl space-y-16 px-6 pb-16">
        <section data-testid="hero" className="space-y-5 pt-8 sm:pt-14">
          <p
            data-testid="audience"
            className="text-sm font-medium uppercase tracking-wide text-muted-foreground"
          >
            For solo Hyperliquid basis traders
          </p>
          <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">
            Midbook
          </h1>
          <p className="text-2xl font-medium sm:text-3xl">
            An agent for your whole on-chain portfolio
          </p>
          <p className="max-w-xl text-muted-foreground">
            Midbook watches your Hyperliquid basis hedges (spot long, perp
            short) and tells you when one is breaking. It drafts the fix. You
            approve it.
          </p>
          <Button
            asChild
            size="lg"
            className="h-10 bg-accent px-4 text-base text-accent-foreground hover:bg-accent/90"
          >
            <Link to="/app" data-testid="cta-app">
              Open console
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        </section>

        <section data-testid="problem" className="space-y-4">
          <h2 className="text-xl font-semibold">Hedges break quietly</h2>
          <p className="max-w-2xl text-muted-foreground">
            Tools show positions per account, not per hedge. Nobody watches the
            pair as one trade, so a basis hedge can go wrong without a single
            alert.
          </p>
          <ul className="grid gap-3 sm:grid-cols-3">
            {problems.map((p) => (
              <li key={p.title} className="rounded-lg border bg-card p-4">
                <h3 className="font-medium">{p.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{p.text}</p>
              </li>
            ))}
          </ul>
          <figure
            data-testid="demo-data"
            className="rounded-lg border bg-card p-4"
          >
            <figcaption className="flex flex-wrap items-center gap-2">
              <Badge data-testid="demo-data-label">Demo data</Badge>
              <span className="text-sm text-muted-foreground">
                Invented example, not a live account.
              </span>
            </figcaption>
            <p className="mt-3 font-medium">HYPE hedge group</p>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
              <div>
                <dt className="text-muted-foreground">Spot</dt>
                <dd>1,000 HYPE</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Perp short</dt>
                <dd>920 HYPE</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Drift</dt>
                <dd className="flex flex-wrap items-center gap-2">
                  +8.0%
                  <span className="inline-flex items-center gap-1 rounded-full bg-status-drifting px-2 py-0.5 text-xs font-medium text-[#1a1203]">
                    <TriangleAlert className="size-3" aria-hidden />
                    Drifting
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Funding</dt>
                <dd>+10.95% / yr</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Liq. distance</dt>
                <dd>42%</dd>
              </div>
            </dl>
          </figure>
        </section>

        <section data-testid="flow" className="space-y-4">
          <h2 className="text-xl font-semibold">Read, explain, draft, approve</h2>
          <ol className="grid gap-3 sm:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-lg border bg-card p-4">
                <s.icon className="size-5 text-muted-foreground" aria-hidden />
                <h3 className="mt-2 font-medium">
                  {i + 1}. {s.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="security" data-testid="security" className="space-y-4">
          <h2 className="text-xl font-semibold">Security</h2>
          <p className="max-w-2xl text-muted-foreground">
            Today Midbook is read-only and holds no keys. When trading lands,
            you approve each move: Midbook drafts it, you check it, and it
            runs with a one-time, trade-only key that can't withdraw and is
            thrown away after that one move. There's no standing trade key, so
            a bug or a hostile message can't move your funds.
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {security.map((s) => (
              <li key={s.title} className="rounded-lg border bg-card p-4">
                <s.icon className="size-5 text-muted-foreground" aria-hidden />
                <h3 className="mt-2 font-medium">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="border-t">
        <p className="mx-auto max-w-5xl px-6 py-4 text-sm text-muted-foreground">
          Phase 1 is read-only: public Hyperliquid data, no keys. Built for
          ETHGlobal Agentic Markets.
        </p>
      </footer>
    </div>
  )
}
