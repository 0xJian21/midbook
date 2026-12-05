import type { CSSProperties, ReactNode } from "react"
import { ArrowRight, Check, ChevronDown, ExternalLink, KeyRound, Newspaper, Paperclip, PenLine, Plus, Wallet } from "lucide-react"
import mascot from "@/assets/midbook-mascot-idle.svg"
import { BrandMark } from "@/BrandMark"

// Static UI mocks for the landing, styled like the console. Every figure is an invented example.

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties

type Status = "live" | "read-only" | "testnet" | "preview"

const STATUS: Record<Status, { label: string; className: string }> = {
  live: { label: "Live", className: "bg-[#0e2a24] text-[#2dd4a7]" },
  "read-only": { label: "Read-only", className: "bg-white/[0.06] text-[#b4c0d4]" },
  testnet: { label: "Testnet", className: "bg-[#56b4e9]/12 text-[#56b4e9]" },
  preview: { label: "Preview", className: "border border-dashed border-white/20 text-[#8b99ae]" },
}

function StatusPill({ status }: { status: Status }) {
  const s = STATUS[status]
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${s.className}`}>
      {status === "live" && <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />}
      {s.label}
    </span>
  )
}

function Mono({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`l-mono grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-[#152138] text-[0.7rem] font-semibold ${className}`}
    >
      {children}
    </span>
  )
}

function Example({ children = "Example" }: { children?: ReactNode }) {
  return <span className="l-mono rounded-md bg-white/[0.06] px-2 py-0.5 text-[0.7rem] uppercase tracking-wider text-[#8b99ae]">{children}</span>
}

function Avatar() {
  return <img src={mascot} alt="" width={30} height={18} className="h-[18px] w-[30px]" />
}

// ---------- 1. Connect wallets and venues ----------

const CONNECTORS: { mono: ReactNode; brand?: string; name: string; what: string; status: Status; first?: boolean }[] = [
  { mono: "HL", brand: "hyperliquid", name: "Hyperliquid", what: "Positions, funding, fills; testnet orders", status: "live", first: true },
  { mono: "UNI", brand: "uniswap", name: "Uniswap", what: "Spot price quotes", status: "read-only" },
  { mono: "ENS", brand: "ens", name: "ENS", what: "Names and avatars", status: "live" },
  { mono: "HBAR", brand: "hedera", name: "Hedera", what: "Audit log on HCS", status: "testnet" },
  { mono: "MCP", brand: "mcp", name: "MCP and x402", what: "Read-only agent API", status: "read-only" },
  { mono: "TG", brand: "telegram", name: "Telegram", what: "Alerts and approvals", status: "live" },
  { mono: "POLY", brand: "polymarket", name: "Polymarket", what: "Trending markets", status: "preview" },
  { mono: <Newspaper className="size-4" />, name: "News", what: "Sources you attach", status: "preview" },
]

export function ConnectorsMock() {
  return (
    <div className="l-panel p-4 sm:p-6" data-testid="connectors-mock" data-reveal style={d(150)}>
      {/* Connecting, in order: the wallet button, a sign-in signature, then each venue lights up. */}
      <ol className="grid gap-2 sm:grid-cols-3" aria-label="Connecting">
        <li className="connect-step flex items-center gap-2 rounded-xl border border-white/[0.07] bg-black/20 p-3 text-sm" style={d(100)}>
          <Wallet className="size-4 text-[#6e8bff]" aria-hidden="true" />
          Connect wallet
        </li>
        <li className="connect-step flex items-center gap-2 rounded-xl border border-white/[0.07] bg-black/20 p-3 text-sm" style={d(700)}>
          <PenLine className="size-4 text-[#6e8bff]" aria-hidden="true" />
          Sign in, no gas
          <Check className="ml-auto size-4 text-[#2dd4a7]" aria-label="Signed" />
        </li>
        <li className="connect-step flex items-center gap-2 rounded-xl border border-[#2dd4a7]/30 bg-[#2dd4a7]/[0.05] p-3 text-sm" style={d(1300)}>
          <span className="l-mono">0x3f9a…a91c</span>
          <span className="text-xs text-[#8b99ae]">watch-only</span>
        </li>
      </ol>
      <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
        {CONNECTORS.map((c, i) => (
          <li
            key={c.name}
            style={d(1700 + i * 160)}
            className={`connect-venue flex items-center gap-3 rounded-xl border p-3 ${
              c.first ? "border-[#2dd4a7]/40 bg-[#2dd4a7]/[0.05] sm:col-span-2" : "border-white/[0.07] bg-white/[0.02]"
            }`}
          >
            {c.brand ? <BrandMark id={c.brand} className="size-10 shrink-0" /> : <Mono className={c.first ? "border-[#2dd4a7]/40" : ""}>{c.mono}</Mono>}
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 font-medium">
                {c.name}
                {c.first && <span className="hidden text-xs font-normal text-[#2dd4a7] sm:inline">First connector</span>}
              </span>
              <span className="block truncate text-sm text-[#8b99ae]">{c.what}</span>
            </span>
            <StatusPill status={c.status} />
          </li>
        ))}
        <li className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 p-3 text-[#8b99ae]">
          <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl border border-dashed border-white/20">
            <Plus className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-[#e8eef6]">Add connector</span>
            <span className="block truncate text-sm">More DEXs plug in the same way</span>
          </span>
        </li>
      </ul>
    </div>
  )
}

// ---------- 2. Ask in plain words ----------

const CHECKS = [
  { title: "Read Hyperliquid positions", value: "1.50 ETH spot · 1.40 ETH short", detail: "Public data from the Hyperliquid info API. No keys." },
  { title: "Checked funding", value: "+10.9% APR, you're earning", detail: "The perp leg's funding, annualised." },
  { title: "Liquidation distance", value: "31.0% away", detail: "Mark price against the short's liquidation price." },
  { title: "Policy check", value: "Within your limits", detail: "$500 per order, $2,000 per day, allowlisted market." },
]

export function ChatMock() {
  return (
    <div className="space-y-5" data-testid="chat-mock">
      <p
        className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-[#6e8bff] px-4 py-2.5 text-[1.05rem] text-[#0b1020]"
        data-reveal
        style={d(0)}
      >
        How's my ETH hedge doing?
      </p>
      <div className="space-y-4" data-reveal style={d(200)}>
        <div className="flex items-center gap-2 text-sm text-[#8b99ae]">
          <Avatar />
          Midbook
          <Example />
          <span className="think ml-1 inline-flex items-center gap-1" style={d(300)} aria-hidden="true">
            thinking
            <span className="think-dot" />
            <span className="think-dot" style={d(150)} />
            <span className="think-dot" style={d(300)} />
          </span>
        </div>
        <div className="answer-expand l-panel overflow-hidden !rounded-2xl" style={d(1300)}>
          <p className="px-4 pt-3 pb-1 text-sm text-[#8b99ae]">What I checked</p>
          {CHECKS.map((c, i) => (
            <details key={c.title} className="tool-row border-t border-white/[0.06] first-of-type:border-t-0" style={d(500 + i * 260)}>
              <summary className="flex items-center gap-3 px-4 py-3 outline-none hover:bg-white/[0.03] focus-visible:bg-white/[0.05]">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-[#0e2a24] text-[#2dd4a7]">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-3">
                  <span className="block font-medium">{c.title}</span>
                  <span className="block truncate text-sm text-[#8b99ae]">{c.value}</span>
                </span>
                <ChevronDown className="tool-chev size-4 shrink-0 text-[#8b99ae]" aria-hidden="true" />
              </summary>
              <p className="px-4 pb-3 pl-13 text-sm text-[#8b99ae]">{c.detail}</p>
            </details>
          ))}
        </div>
      </div>
      <div data-reveal style={d(2100)}>
        <p className="flex items-center gap-3 text-[clamp(1.5rem,1.1rem+1.4vw,2.1rem)] font-semibold tracking-tight">
          <span className="size-2.5 shrink-0 rounded-full bg-[#f5b841]" aria-hidden="true" />
          93% hedged · 0.10 ETH exposed
        </p>
        <p className="mt-2 max-w-[52ch] text-[1.05rem] leading-relaxed text-[#b4c0d4]">
          Your ETH is mostly covered, but a bit under target. Fix: add 0.10 ETH to your Hyperliquid short.
        </p>
        <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#6e8bff]/30 bg-[#6e8bff]/[0.08] px-3 py-1.5 text-sm text-[#b4c0d4]" data-reveal style={d(2600)}>
          Next: approve the fix, once
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </p>
      </div>
    </div>
  )
}

// ---------- News: attach a story, the agent cites it, the intent quotes it ----------

const HEADLINE = "ETH funding turns negative as perp shorts pile in"

export function NewsMock() {
  return (
    <div className="grid gap-3" data-testid="news-mock">
      <div className="l-panel space-y-3 p-4" data-reveal style={d(100)} data-testid="news-attached">
        <p className="flex items-center gap-2 text-sm text-[#8b99ae]">
          <Paperclip className="size-3.5" aria-hidden="true" />
          Attached to the chat
          <Example />
        </p>
        <div className="flex items-start gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#152138]">
            <Newspaper className="size-4 text-[#6e8bff]" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block font-medium">{HEADLINE}</span>
            <span className="block text-sm text-[#8b99ae]">[1] An allowlisted outlet · 2h ago</span>
          </span>
        </div>
        <p className="ml-auto w-fit rounded-2xl rounded-br-md bg-[#6e8bff] px-4 py-2 text-[#0b1020]">Does this change my ETH hedge?</p>
      </div>
      <div className="l-panel space-y-2 p-4" data-reveal style={d(700)} data-testid="news-cited">
        <p className="flex items-center gap-2 text-sm text-[#8b99ae]">
          <Avatar />
          Midbook
        </p>
        <p className="text-[1.05rem] leading-relaxed">
          Negative funding means your short now <em>pays</em> about 4% a year <sup className="text-[#6e8bff]">[1]</sup>. Your hedge is still 93% covered, so the fix is
          small.
        </p>
      </div>
      <div className="l-panel space-y-2 border-[#6e8bff]/30 p-4" data-reveal style={d(1300)} data-testid="news-intent">
        <p className="flex items-center justify-between gap-2">
          <span className="font-medium">Sell 0.10 ETH-PERP</span>
          <StatusPill status="testnet" />
        </p>
        <p className="text-sm text-[#b4c0d4]">
          <span className="text-[#8b99ae]">Why:</span> drift +7% over your 5% threshold, and “{HEADLINE}” <sup className="text-[#6e8bff]">[1]</sup>.
        </p>
      </div>
    </div>
  )
}

// ---------- 3. Intent, approval, result ----------

function StepHead({ n, label }: { n: number; label: string }) {
  return (
    <p className="l-kicker flex items-center gap-2">
      <span className="grid size-5 place-items-center rounded-full border border-white/20 text-[0.65rem] tracking-normal">{n}</span>
      {label}
    </p>
  )
}

function FlowLink({ delay }: { delay: number }) {
  return (
    <span aria-hidden="true" className="flex items-center justify-center lg:w-10">
      <span className="flow-link block h-8 w-px bg-gradient-to-b from-[#6e8bff] to-[#2dd4a7] lg:h-px lg:w-full lg:bg-gradient-to-r" style={d(delay)} />
    </span>
  )
}

function Tick({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      <Check className="size-4 shrink-0 text-[#2dd4a7]" aria-hidden="true" />
      {children}
    </li>
  )
}

export function FlowMock() {
  return (
    <div className="flex flex-col lg:flex-row lg:items-stretch" data-testid="flow-mock">
      <article className="flow-step l-panel flex-1 space-y-4 p-5" style={d(100)} data-testid="flow-intent">
        <StepHead n={1} label="Intent" />
        <div>
          <p className="text-xl font-semibold tracking-tight">Sell 0.10 ETH-PERP</p>
          <p className="mt-1 text-sm text-[#8b99ae]">IOC · Hyperliquid testnet · ≈ $350</p>
        </div>
        <p className="l-mono text-sm text-[#b4c0d4]">drift 6.7% → 0.0%</p>
        <ul className="space-y-2 border-t border-white/[0.07] pt-4">
          <Tick>$350 of $500 per order</Tick>
          <Tick>$350 of $2,000 today</Tick>
          <Tick>ETH-PERP on the allowlist</Tick>
        </ul>
      </article>
      <FlowLink delay={700} />
      <article className="flow-step l-panel relative flex-1 space-y-4 p-5" style={d(1000)} data-testid="flow-approve">
        <StepHead n={2} label="Approve" />
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-[#6e8bff]/15 text-[#6e8bff]">
            <KeyRound className="size-5" aria-hidden="true" />
          </span>
          <p className="text-xl font-semibold tracking-tight">Single-use approval</p>
        </div>
        <ul className="space-y-2">
          <Tick>Scoped to this one intent</Tick>
          <Tick>Expires after 10 minutes</Tick>
          <Tick>Spent on use, never reused</Tick>
        </ul>
        <p
          className="flow-stamp inline-flex items-center gap-2 rounded-full bg-[#0e2a24] px-3 py-1.5 text-sm font-medium text-[#2dd4a7]"
          style={d(1700)}
        >
          <Check className="size-4" aria-hidden="true" />
          Approved by you
        </p>
      </article>
      <FlowLink delay={2100} />
      <article className="flow-step l-panel flex-1 space-y-4 p-5" style={d(2400)} data-testid="flow-result">
        <StepHead n={3} label="Result" />
        <div>
          <p className="text-xl font-semibold tracking-tight">Filled 0.10 ETH</p>
          <p className="l-mono mt-1 text-sm text-[#8b99ae]">avg 3,498.20 · testnet</p>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-black/20 p-3">
          <p className="text-sm font-medium">Audit on Hedera</p>
          <p className="l-mono mt-1 text-xs text-[#8b99ae]">HCS topic 0.0.11719294</p>
          <a
            href="https://hashscan.io/testnet/topic/0.0.11719294"
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 rounded-sm text-sm text-[#6e8bff] underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-[#6e8bff]"
          >
            View on HashScan
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </article>
    </div>
  )
}

// ---------- 4. Signals ----------

export function SignalsMock() {
  return (
    <div className="l-panel space-y-4 p-4 sm:p-6" data-testid="signals-mock" data-reveal style={d(150)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[#8b99ae]">Read together</p>
        <StatusPill status="preview" />
      </div>
      <ul className="space-y-2">
        <li className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
          <Mono>HL</Mono>
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-[#8b99ae]">Your position</span>
            <span className="block font-medium">Long 1.0 ETH-PERP</span>
          </span>
        </li>
        <li className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
          <Mono>POLY</Mono>
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-[#8b99ae]">Trending market</span>
            <span className="block font-medium">ETH below $3,000 on Dec 31?</span>
            <span className="mt-2 flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                <span className="block h-full w-[22%] rounded-full bg-[#b4c0d4]" />
              </span>
              <span className="l-mono text-sm">22% YES</span>
            </span>
          </span>
        </li>
        <li className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
          <Mono>
            <Newspaper className="size-4" />
          </Mono>
          <span className="min-w-0 flex-1">
            <span className="block text-sm text-[#8b99ae]">News sources</span>
            <span className="block font-medium">2 articles attached</span>
          </span>
        </li>
      </ul>
      <div className="rounded-2xl border border-[#6e8bff]/30 bg-[#6e8bff]/[0.06] p-4" data-testid="signals-suggestion">
        <p className="flex items-center gap-2 text-sm text-[#8b99ae]">
          <Avatar />
          Suggestion
          <Example>Preview</Example>
        </p>
        <p className="mt-2 text-[1.05rem] leading-relaxed">
          You're long 1 ETH. YES on "ETH below $3,000" costs 22¢ and pays $1 if ETH falls, which offsets part of the perp loss.
        </p>
        <p className="mt-3 text-sm text-[#8b99ae]">A suggestion only. Polymarket orders are not wired.</p>
      </div>
    </div>
  )
}
