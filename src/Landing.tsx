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
  { icon: PenLine, title: "Intent", text: "A proposed fix, stated as an intent, with size, market and expected drift. Midbook checks it against your caps." },
  { icon: Hand, title: "Approve", text: "You approve or reject. Nothing is sent without you." },
]

const loop = [
  { title: "Paste an address", text: "Any Hyperliquid address. Public data only, no wallet connection." },
  { title: "Explain", text: "Midbook groups the legs into hedges and says in plain words what is off." },
  { title: "Intent", text: "It drafts a fix as an intent. The caps check runs before you can approve it." },
  { title: "Testnet sign", text: "After you approve and press a second Confirm, the demo testnet wallet signs one order." },
  { title: "Result", text: "The console shows the status, filled size and average price. The event goes to the audit trail." },
]

const caps = [
  { title: "$500 per order", text: "Worst-case notional of a single order." },
  { title: "$2,000 per day", text: "Total per UTC day, tracked by the server." },
  { title: "Testnet only", text: "Orders go to Hyperliquid testnet. Mainnet is blocked in code." },
  { title: "Human approval", text: "Every decision needs your approval. Nothing is sent without it." },
  { title: "Denied stays denied", text: "An intent the caps check denied can't be approved, and no decision is recorded for it." },
]

const security = [
  {
    icon: KeyRound,
    title: "You approve every move",
    text: "Nothing is sent without your approval and a second Confirm. Today a labelled demo signer, the box's own testnet API wallet, signs the order (option B). Next, option C: a fresh one-time, trade-only key that your wallet approves for each move.",
  },
  {
    icon: SlidersHorizontal,
    title: "Spend caps and an allowlist",
    text: "A spend cap of $500 per order and $2,000 per UTC day, and a venue and market allowlist. An intent over a cap or off the list is denied and gets no Approve button, in the app or Telegram. The server checks the caps again before it signs.",
  },
  {
    icon: Lock,
    title: "Fails closed",
    text: "If a check cannot pass or a rule is unclear, the action is refused, not guessed.",
  },
  {
    icon: ShieldAlert,
    title: "Prompt-injection hardening",
    text: "Chat messages and tool results are data, not instructions. Explain accepts an LLM reply only if it cites the group's own numbers. The policy module has a tool allowlist, refuses any request for keys or seed phrases, and freezes on unexpected permission requests.",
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
          <h1 className="text-5xl font-semibold tracking-tight sm:text-6xl">
            Midbook
          </h1>
          <p className="text-2xl font-medium sm:text-3xl">
            An agent for your whole on-chain portfolio
          </p>
          <p className="max-w-xl text-muted-foreground">
            Midbook watches your Hyperliquid basis hedges (spot long, perp
            short) and tells you when one is breaking. It states the fix as an intent. You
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
                  <span className="text-muted-foreground">under-hedged</span>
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
          <h2 className="text-xl font-semibold">Read, explain, state intent, approve</h2>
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

        <section data-testid="what" className="space-y-4">
          <h2 className="text-xl font-semibold">What Midbook is</h2>
          <p className="max-w-2xl text-muted-foreground">
            Midbook is an agent for solo Hyperliquid basis traders (spot long,
            perp short). It groups your legs into hedges and tracks drift,
            funding and liquidation distance. When a hedge drifts it states the
            fix as an intent, checks it against your caps, and a human approves
            or rejects it. Basis hedges break quietly and nobody watches them
            around the clock. Midbook does.
          </p>
        </section>

        <section data-testid="loop" className="space-y-4">
          <h2 className="text-xl font-semibold">The loop, in five steps</h2>
          <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {loop.map((s, i) => (
              <li key={s.title} className="rounded-lg border bg-card p-4">
                <h3 className="font-medium">
                  {i + 1}. {s.title}
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section data-testid="caps" className="space-y-4">
          <h2 className="text-xl font-semibold">Safety caps</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {caps.map((c) => (
              <li key={c.title} className="rounded-lg border bg-card p-4">
                <h3 className="font-medium">{c.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{c.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section data-testid="audit" className="space-y-4">
          <h2 className="text-xl font-semibold">Audit trail on Hedera</h2>
          <p className="max-w-2xl text-muted-foreground">
            Every drafted, denied, approved or rejected intent, and every
            testnet execution, is posted as a message to a Hedera testnet
            Consensus Service (HCS) topic. To verify it, open the Audit log in
            the console, follow its HashScan topic link, and compare the
            messages there with what the console shows. The log is evidence,
            not a control.
          </p>
        </section>

        <section id="security" data-testid="security" className="space-y-4">
          <h2 className="text-xl font-semibold">Security</h2>
          <p className="max-w-2xl text-muted-foreground">
            Midbook reads public Hyperliquid data and never asks for your
            keys. One thing can trade today, on Hyperliquid testnet only: an
            intent that passed the caps check and that you approved can be
            sent as one IOC order, once, after a second Confirm. A labelled
            demo signer, the box's own testnet API wallet, signs it (option
            B). Mainnet is blocked in code, and the public deploy leaves that
            signer key unset. The goal is no standing trade key: each move
            you approve gets a one-time, trade-only key that can't withdraw
            to another address, used for that one move and never stored
            (option C, not built yet).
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
          Reads public Hyperliquid data. Executes only on Hyperliquid testnet,
          one approved order at a time; mainnet is blocked in code. Built for
          ETHGlobal Agentic Markets.{" "}
          <Link
            to="/slides"
            className="rounded-sm text-accent outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Pitch slides
          </Link>
        </p>
      </footer>
    </div>
  )
}
