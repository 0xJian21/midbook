import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react"
import { Link, useNavigate, useParams, useSearchParams } from "react-router"
import { AlertTriangle, ArrowUp, CheckCircle2, ChevronDown, CircleAlert, Loader2, Lock } from "lucide-react"
import { AgentTurnView, CalculatorView } from "@/AgentTurn"
import { AttachSource } from "@/AttachSource"
import { DraftCard } from "@/DraftCard"
import { ExecutePanel } from "@/ExecutePanel"
import { InteractiveMascot, Mascot, type MascotState } from "@/Mascot"
import { ResultPanel } from "@/ResultPanel"
import { TrendsView } from "@/SuggestionCards"
import { SourceChips, SourceLinks } from "@/SourceChips"
import { AttachmentChip, SelectedChips } from "@/SelectedChips"
import { takeSelected } from "@/lib/signals/selection"
import { loadFeed, type Feed } from "@/lib/signals/feed"
import { tokenPrice } from "@/lib/signals/tokens"
import { Sparkline } from "@/Sparkline"
import { newsAttachment, tokenAttachment } from "@/lib/signals/attachments"
import type { ChatAttachment } from "@/lib/chatClient"
import { getWallet, logIn, subscribeWallet } from "@/lib/wallet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { approvalLost, approvalRecorded, getPosted, subscribePosted } from "@/lib/audit/postEvent"
import { hashscanTopicUrl, type AuditResponse } from "@/lib/audit/client"
import { targetLabel } from "@/lib/chatAgent"
import { decidePlan, sendMessage, stateFix } from "@/lib/chatRun"
import {
  createSession,
  getSessions,
  saveSession,
  subscribeSessions,
  updateSession,
  patchMessage,
  type ChatMessage,
  type CheckMessage,
  type ExplainMessage,
  type Headline,
  type PlanMessage,
  type Session,
  type TextMessage,
  type ToolStep,
} from "@/lib/chatStore"
import { DATA_SOURCE_LABEL } from "@/lib/demo"
import { detachSource, intentWhy } from "@/lib/signals/attach"

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

const RISK = {
  healthy: { label: "On target", dot: "bg-status-healthy", text: "text-status-healthy", Icon: CheckCircle2 },
  drifting: { label: "Drifting", dot: "bg-status-drifting", text: "text-status-drifting", Icon: AlertTriangle },
  breached: { label: "Needs attention", dot: "bg-status-breached", text: "text-status-breached", Icon: CircleAlert },
} as const

const LOCK_LINE = "Read-only by default. Midbook can never withdraw."

// The chat: /app (a new chat) and /app/c/:id (a saved one). ?demo=1 and ?address=0x… on /app start a chat.
export function ChatPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const sessions = useSyncExternalStore(subscribeSessions, getSessions)
  const session = id ? sessions.find((s) => s.id === id) : undefined
  const started = useRef(false)

  function start(text: string, userInitiated: boolean, attachments: ChatAttachment[] = []) {
    const s = createSession(Date.now())
    saveSession(s)
    navigate(`/app/c/${s.id}`, { replace: !userInitiated })
    void sendMessage(s.id, text, { userInitiated, attachments })
  }

  // A link-started chat (?demo=1, ?address=) reads and explains, but states no fix until the user asks.
  const startFromLink = useEffectEvent(() => {
    const address = params.get("address")
    const text = address ? `Check ${address}` : params.get("demo") === "1" ? "Show me the demo portfolio" : null
    if (!text || started.current) return
    started.current = true
    start(text, false)
  })
  useEffect(() => {
    if (!id) startFromLink()
  }, [id])

  if (!id) return <Home onSend={(t, a) => start(t, true, a)} ask={params.get("ask")?.slice(0, 500) ?? ""} />
  if (!session) {
    return (
      <main className="grid flex-1 place-items-center p-6 text-center">
        <div className="space-y-3">
          <Mascot state="alert" className="mx-auto h-12" />
          <h1 className="text-xl font-semibold">This chat is gone</h1>
          <p className="text-muted-foreground">It was deleted, or it was saved in another browser.</p>
          <Link to="/app" className="text-accent underline-offset-4 hover:underline">
            Start a new chat
          </Link>
        </div>
      </main>
    )
  }
  return <Thread key={session.id} s={session} />
}

// ---- Home: an empty chat ----

// ask: text from a "Use in chat" link, put in the input for the user to send (never sent by itself).
function Home({ onSend, ask }: { onSend: (text: string, attachments?: ChatAttachment[]) => void; ask: string }) {
  const [feed, setFeed] = useState<Feed | null>(null)
  const signedIn = useSyncExternalStore(subscribeWallet, getWallet) !== null
  useEffect(() => {
    loadFeed().then(setFeed, () => setFeed({ news: [], markets: [], tokens: [], failed: ["news", "markets", "tokens"] }))
  }, [])
  const chips = [
    { label: "Check my hedge", text: "Check my hedge: drift, funding and liquidation distance." },
    { label: "Hedge BTC with a prediction market", text: "Hedge a BTC perp with a Polymarket market." },
    { label: "How do approvals work?", text: "How do approvals work?" },
  ]
  const news = (feed?.news ?? []).slice(0, 3)
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden">
      <Glow />
      <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 pt-10 pb-6 md:pt-0">
        <InteractiveMascot state="idle" className="h-14 self-start md:h-16" />
        <h1 className="mt-4 text-[2rem] leading-tight font-semibold tracking-tight md:text-[2.5rem]">What should we look at?</h1>
        <p className="mt-2 text-base text-muted-foreground">Ask about your positions, a coin or a market. Nothing moves without your yes.</p>
        {signedIn ? <Composer className="mt-6 w-full" onSend={(t) => onSend(t, takeSelected())} big autoFocus initial={ask} /> : <SignInGate className="mt-6 w-full" />}
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Suggestions">
          {chips.map((c) => (
            <li key={c.label}>
              <button
                type="button"
                onClick={() => (signedIn ? onSend(c.text, takeSelected()) : void logIn().catch(() => undefined))}
                className="rounded-full border border-raised/70 bg-panel/50 px-3.5 py-1.5 text-sm text-foreground/90 outline-none transition-colors hover:border-raised hover:bg-panel focus-visible:ring-2 focus-visible:ring-ring"
              >
                {c.label}
              </button>
            </li>
          ))}
        </ul>
        <section className="mt-7" aria-labelledby="home-news" data-testid="home-news">
          <h2 id="home-news" className="text-sm text-muted-foreground">
            From today's news
          </h2>
          <ul className="mt-2 space-y-2">
            {feed === null
              ? [0, 1, 2].map((i) => <li key={i} className="h-9 w-3/4 animate-pulse rounded-full bg-raised/40" />)
              : news.map((n) => (
                  <li key={n.url}>
                    <button
                      type="button"
                      onClick={() => (signedIn ? onSend(`What does this mean for my positions? “${n.title}”`, [newsAttachment(n)]) : void logIn().catch(() => undefined))}
                      className="inline-flex max-w-full items-center gap-2 rounded-full bg-raised/50 py-1.5 pr-3.5 pl-1.5 text-left text-sm text-foreground/90 outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
                      data-testid="home-news-prompt"
                    >
                      {n.image ? <img src={n.image} alt="" referrerPolicy="no-referrer" className="size-6 shrink-0 rounded-full object-cover" /> : <span className="size-6 shrink-0 rounded-full bg-raised" />}
                      <span className="truncate">{n.title}</span>
                    </button>
                  </li>
                ))}
          </ul>
        </section>
        {(feed === null || feed.tokens.length > 0) && (
          <section className="mt-7" aria-labelledby="home-tokens" data-testid="home-tokens">
            <h2 id="home-tokens" className="text-sm text-muted-foreground">
              Trending tokens
            </h2>
            <ul className="mt-2 flex gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {feed === null
                ? [0, 1, 2, 3].map((i) => <li key={i} className="h-[74px] w-40 shrink-0 animate-pulse rounded-2xl bg-raised/40" />)
                : feed.tokens.map((t) => (
                    <li key={t.id} className="shrink-0">
                      <button
                        type="button"
                        onClick={() => (signedIn ? onSend(`What's going on with ${t.symbol}?`, [tokenAttachment(t)]) : void logIn().catch(() => undefined))}
                        className="w-40 rounded-2xl border border-raised/70 bg-panel/50 p-3 text-left outline-none transition-colors hover:border-raised hover:bg-panel focus-visible:ring-2 focus-visible:ring-ring"
                        data-testid="home-token"
                      >
                        <span className="flex items-center gap-1.5">
                          {t.image && <img src={t.image} alt="" referrerPolicy="no-referrer" className="size-4 rounded-full" />}
                          <span className="truncate text-sm font-semibold">{t.symbol}</span>
                          {t.change24h !== null && (
                            <span className={`ml-auto font-figure text-xs ${t.change24h >= 0 ? "text-status-healthy" : "text-status-breached"}`}>
                              {`${t.change24h >= 0 ? "+" : ""}${t.change24h.toFixed(1)}%`}
                            </span>
                          )}
                        </span>
                        <span className="mt-1.5 flex items-end justify-between gap-2">
                          <span className="font-figure text-sm">{tokenPrice(t.priceUsd)}</span>
                          <Sparkline values={t.sparkline} className="h-6 w-14" />
                        </span>
                      </button>
                    </li>
                  ))}
            </ul>
          </section>
        )}
      </div>
      <LockLine />
    </main>
  )
}

// Chat needs an account: chats are kept per user, and the agent reads that user's wallet.
function SignInGate({ className = "" }: { className?: string }) {
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null })
  async function go() {
    setState({ busy: true, error: null })
    try {
      await logIn()
      setState({ busy: false, error: null })
    } catch (e) {
      const text = e instanceof Error ? e.message.split("\n")[0] : "Sign-in failed."
      setState({ busy: false, error: /reject|denied|cancel/i.test(text) ? "You cancelled in the wallet." : text })
    }
  }
  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-[28px] border border-raised bg-panel/90 p-2.5 pl-5 ${className}`} data-testid="sign-in-gate">
      <p className="min-w-0 flex-1 text-[15px] text-muted-foreground">{state.error ?? "Sign in to chat. Email or wallet, no gas."}</p>
      <Button className="h-11 rounded-full px-6" onClick={() => void go()} disabled={state.busy} data-testid="sign-in-chat">
        {state.busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        Sign in
      </Button>
    </div>
  )
}

function Glow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgba(110,139,255,0.16),transparent)]"
    />
  )
}

function LockLine() {
  return (
    <p className="flex items-center justify-center gap-1.5 px-4 pb-4 text-center text-xs text-subtle" data-testid="lock-line">
      <Lock className="size-3.5 shrink-0" aria-hidden="true" />
      {LOCK_LINE} You approve each move with a single-use approval.
    </p>
  )
}

function Composer({
  onSend,
  disabled = false,
  big = false,
  autoFocus = false,
  className = "",
  attach,
  initial = "",
}: {
  initial?: string
  onSend: (text: string) => void
  disabled?: boolean
  big?: boolean
  autoFocus?: boolean
  className?: string
  // The attach-source button, before the text (a saved chat only).
  attach?: ReactNode
}) {
  const [text, setText] = useState(initial)
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [text])

  function submit(e?: FormEvent) {
    e?.preventDefault()
    const t = text.trim()
    if (!t || disabled) return
    setText("")
    onSend(t)
  }

  return (
    <form
      onSubmit={submit}
      className={`rounded-[28px] border border-raised bg-panel/90 shadow-[0_8px_40px_-12px_rgba(0,0,0,0.6)] transition-colors focus-within:border-accent/50 ${
        big ? "p-2.5 pl-5" : attach ? "p-2 pl-1.5" : "p-2 pl-4"
      } ${className}`}
    >
      <SelectedChips />
      <div className="flex items-end gap-2">
      {attach}
      <textarea
        ref={ref}
        rows={1}
        value={text}
        autoFocus={autoFocus}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
        }}
        aria-label="Message Midbook"
        placeholder="Ask about your positions, a coin or a market"
        spellCheck={false}
        className={`max-h-40 min-w-0 flex-1 resize-none bg-transparent leading-6 text-foreground outline-none placeholder:text-subtle ${
          big ? "py-2.5 text-base" : "py-2 text-[15px]"
        }`}
      />
      <button
        type="submit"
        aria-label="Send"
        disabled={disabled || !text.trim()}
        className={`grid shrink-0 place-items-center rounded-full bg-foreground text-background transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-raised disabled:text-subtle ${
          big ? "size-11" : "size-10"
        }`}
      >
        <ArrowUp className="size-5" aria-hidden="true" />
      </button>
      </div>
    </form>
  )
}

// ---- A saved chat ----

// The result panel sits beside the chat from lg up and inline above the intent below it: rendered once, never twice.
const WIDE = "(min-width: 1024px)"
const subscribeWide = (l: () => void) => {
  const q = window.matchMedia(WIDE)
  q.addEventListener("change", l)
  return () => q.removeEventListener("change", l)
}
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches)

function isBusy(s: Session) {
  return s.messages.some(
    (m) => m.role === "agent" && ((m.kind === "check" && m.status === "running") || (m.kind === "explain" && m.state.status === "loading") || (m.kind === "trends" && m.status === "running") || (m.kind === "agent" && (m.status === "thinking" || m.status === "working"))),
  )
}

function mascotFor(block: ChatMessage[], busy: boolean): MascotState {
  if (busy) return "thinking"
  const exec = block.findLast((m): m is PlanMessage => m.role === "agent" && m.kind === "plan")?.exec
  if (exec) return exec.ok && exec.status === "filled" ? "happy" : "alert"
  const alert = block.some(
    (m) =>
      m.role === "agent" &&
      ((m.kind === "check" && (m.status === "error" || m.headline?.risk === "breached")) || (m.kind === "text" && m.tone === "alert")),
  )
  return alert ? "alert" : "idle"
}

// Consecutive agent messages after a user message form one reply, under one mascot header.
function blocks(messages: ChatMessage[]) {
  const out: { user?: ChatMessage; agent: ChatMessage[] }[] = []
  for (const m of messages) {
    if (m.role === "user") out.push({ user: m, agent: [] })
    else if (out.length === 0) out.push({ agent: [m] })
    else out[out.length - 1].agent.push(m)
  }
  return out
}

function Thread({ s }: { s: Session }) {
  const busy = isBusy(s)
  const signedIn = useSyncExternalStore(subscribeWallet, getWallet) !== null
  const lastPlan = s.messages.findLast((m): m is PlanMessage => m.role === "agent" && m.kind === "plan")
  const [panelClosed, setPanelClosed] = useState<string | null>(null)
  const wide = useWide()
  const showPanel = wide && lastPlan !== undefined && panelClosed !== lastPlan.id
  const end = useRef<HTMLDivElement>(null)
  const count = s.messages.length
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" })
  }, [count])
  const list = blocks(s.messages)
  const source = s.target?.kind === "demo" ? "demo" : "live"

  return (
    <main className="relative flex flex-1">
      <Glow />
      <div className="relative flex min-w-0 flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 pt-5 md:px-6">
          <InteractiveMascot state={mascotFor(list.at(-1)?.agent ?? [], busy)} className="h-7" />
          <h1 className="min-w-0 truncate text-sm font-medium text-muted-foreground" data-testid="chat-title">
            {s.title}
          </h1>
          {s.target && (
            <span
              className={`ml-auto shrink-0 rounded-full border px-2.5 py-0.5 text-xs ${
                source === "demo" ? "border-status-drifting/40 text-status-drifting" : "border-raised text-muted-foreground"
              }`}
              data-testid="chat-source"
            >
              {source === "demo" ? DATA_SOURCE_LABEL.demo : `Live · ${targetLabel(s.target)}`}
            </span>
          )}
        </div>
        <div className="mx-auto w-full max-w-3xl flex-1 space-y-7 px-4 pt-5 pb-8 md:px-6" data-testid="chat-thread">
          {list.map((b, i) => (
            <div key={b.user?.id ?? b.agent[0]?.id ?? i} className="space-y-5">
              {b.user && b.user.role === "user" && <UserBubble text={b.user.text} attachments={b.user.attachments} />}
              {b.agent.length > 0 && (
                <div className="space-y-4">
                  <AgentHeader state={mascotFor(b.agent, busy && i === list.length - 1)} />
                  {b.agent.map((m) =>
                    m.role === "agent" ? (
                      <AgentMessageView key={m.id} m={m} s={s} latestPlanId={lastPlan?.id} inlinePanel={!wide} />
                    ) : null,
                  )}
                </div>
              )}
            </div>
          ))}
          {/* Scrolled to on a new message; the margin keeps the last message clear of the sticky composer. */}
          <div ref={end} className="scroll-mb-36" />
        </div>
        <div className="sticky bottom-0 z-20 bg-[linear-gradient(to_top,var(--background)_75%,transparent)] pt-8">
          <div className="mx-auto w-full max-w-3xl px-4 md:px-6">
            <SourceChips sources={s.sources ?? []} onRemove={(url) => updateSession(s.id, (x) => detachSource(x, url, Date.now()))} />
            {signedIn ? (
              <Composer onSend={(t) => void sendMessage(s.id, t, { userInitiated: true, attachments: takeSelected() })} disabled={busy} attach={<AttachSource session={s} />} />
            ) : (
              <SignInGate />
            )}
          </div>
          <div className="pt-2.5">
            <LockLine />
          </div>
        </div>
      </div>
      {showPanel && (
        <aside className="relative w-[380px] shrink-0 py-5 pr-6" aria-label="Result">
          <div className="sticky top-5">
            <ResultPanel plan={lastPlan} onClose={() => setPanelClosed(lastPlan.id)} />
          </div>
        </aside>
      )}
    </main>
  )
}

function UserBubble({ text, attachments = [] }: { text: string; attachments?: ChatAttachment[] }) {
  return (
    <div className="flex flex-col items-end gap-2">
      {attachments.length > 0 && (
        <ul className="flex max-w-[85%] flex-wrap justify-end gap-1.5" aria-label="Attached" data-testid="user-attachments">
          {attachments.map((a) => (
            <AttachmentChip key={a.kind === "news" ? a.url : a.id} a={a} />
          ))}
        </ul>
      )}
      <p
        className="max-w-[85%] rounded-3xl rounded-br-lg bg-raised px-4 py-2.5 text-[15px] leading-6 break-words whitespace-pre-wrap"
        data-testid="user-message"
      >
        {text}
      </p>
    </div>
  )
}

function AgentHeader({ state }: { state: MascotState }) {
  return (
    <div className="flex items-center gap-2.5">
      <Mascot state={state} className="h-6" />
      <span className="text-sm font-medium text-muted-foreground">Midbook</span>
      {state === "thinking" && (
        <span className="text-sm text-subtle" role="status">
          working…
        </span>
      )}
    </div>
  )
}

function AgentMessageView({
  m,
  s,
  latestPlanId,
  inlinePanel,
}: {
  m: Exclude<ChatMessage, { role: "user" }>
  s: Session
  latestPlanId?: string
  inlinePanel: boolean
}) {
  if (m.kind === "text") return <TextView m={m} s={s} />
  if (m.kind === "check") return <CheckView m={m} />
  if (m.kind === "explain") return <ExplainView m={m} />
  if (m.kind === "trends") return <TrendsView m={m} />
  if (m.kind === "agent") return <AgentTurnView m={m} />
  if (m.kind === "calculator") return <CalculatorView m={m} s={s} />
  return <PlanView m={m} s={s} latest={m.id === latestPlanId} inlinePanel={inlinePanel} />
}

function TextView({ m, s }: { m: TextMessage; s: Session }) {
  return (
    <div className="space-y-3">
      <p
        className={`text-[15px] leading-7 break-words ${m.tone === "alert" ? "border-l-2 border-status-breached pl-3" : ""}`}
        data-testid="agent-text"
      >
        {m.text}
      </p>
      {m.action === "prediction" && (
        <Link
          to={`/app/prediction?session=${s.id}`}
          className="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-90"
          data-testid="chat-open-prediction"
        >
          Open the perp + prediction hedge
        </Link>
      )}
      {m.action === "fix" && (
        <Button className="h-10 rounded-full px-5" onClick={() => stateFix(s.id)} data-testid="chat-state-fix">
          State the fix
        </Button>
      )}
    </div>
  )
}

// ---- What I checked: the tool cards ----

const PENDING = ["Read Hyperliquid positions", "Grouped hedges", "Checked funding", "Liquidation distance", "Policy check"]

function CheckView({ m }: { m: CheckMessage }) {
  return (
    <div className="space-y-5">
      <section
        className="overflow-hidden rounded-2xl border border-raised bg-panel/70"
        aria-label="What I checked"
        data-testid="tool-cards"
      >
        <h2 className="px-4 pt-3 pb-1.5 text-xs font-medium text-muted-foreground">What I checked</h2>
        <ul className="divide-y divide-raised/70">
          {m.status === "running"
            ? PENDING.map((title, i) => <PendingRow key={title} title={title} active={i === 0} />)
            : m.steps.map((step, i) => <ToolCard key={step.id} step={step} index={i} />)}
        </ul>
      </section>
      {m.status === "error" && (
        <p className="border-l-2 border-status-breached pl-3 text-[15px] leading-7" role="alert" data-testid="check-error">
          I couldn't read {targetLabel(m.target)}: {m.error}
        </p>
      )}
      {m.headline && m.headline.groups > 0 && <HeadlineView h={m.headline} />}
    </div>
  )
}

function PendingRow({ title, active }: { title: string; active: boolean }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3 text-sm text-subtle">
      {active ? (
        <Loader2 className="size-5 animate-spin text-accent" aria-hidden="true" />
      ) : (
        <span className="size-5 rounded-full border border-raised" aria-hidden="true" />
      )}
      <span className={active ? "text-foreground" : ""}>{active ? "Reading Hyperliquid positions…" : title}</span>
    </li>
  )
}

const STEP_ICON = {
  ok: { Icon: CheckCircle2, cls: "text-status-healthy bg-status-healthy-bg", word: "OK" },
  warn: { Icon: AlertTriangle, cls: "text-status-drifting bg-status-drifting-bg", word: "Attention" },
  error: { Icon: CircleAlert, cls: "text-status-breached bg-status-breached-bg", word: "Alert" },
} as const

function ToolCard({ step, index }: { step: ToolStep; index: number }) {
  const [open, setOpen] = useState(false)
  const { Icon, cls, word } = STEP_ICON[step.status]
  const panelId = `tool-${step.id}-detail`
  return (
    <li
      className="animate-in fade-in slide-in-from-bottom-1 fill-mode-both"
      style={{ animationDelay: `${index * 90}ms` }}
      data-testid={`tool-card-${step.id}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-raised/40 focus-visible:bg-raised/40"
      >
        <span className={`grid size-6 shrink-0 place-items-center rounded-full ${cls}`}>
          <Icon className="size-3.5" aria-label={word} />
        </span>
        <span className="min-w-0 flex-1 sm:flex sm:items-baseline sm:gap-2.5">
          <span className="block shrink-0 text-[15px] font-medium">{step.title}</span>
          <span className="block text-sm text-muted-foreground sm:truncate" data-testid={`tool-result-${step.id}`}>
            {step.result}
          </span>
        </span>
        <ChevronDown className={`size-4 shrink-0 text-subtle transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <ul id={panelId} className="space-y-1 px-4 pb-3.5 pl-13 text-sm text-muted-foreground" data-testid={`tool-detail-${step.id}`}>
          {step.detail.map((line, i) => (
            <li key={i} className="font-figure text-[12.5px] leading-5 break-words">
              {line}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

function HeadlineView({ h }: { h: Headline }) {
  const r = RISK[h.risk]
  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-3 text-2xl font-semibold tracking-tight md:text-[2rem]" data-testid="chat-headline">
        <span className={`size-2.5 shrink-0 rounded-full ${r.dot}`} aria-hidden="true" />
        <span>
          {h.hedgedPct === null ? "—" : `${Math.round(h.hedgedPct)}% hedged`}
          <span className="px-2 text-subtle">·</span>
          {usd0.format(h.exposedUsd)} exposed
        </span>
      </p>
      <p className={`flex items-center gap-1.5 pl-5.5 text-sm ${r.text}`} data-testid="chat-risk">
        <r.Icon className="size-4" aria-hidden="true" />
        {r.label} · {h.groups} hedge {h.groups === 1 ? "group" : "groups"}
      </p>
    </div>
  )
}

// ---- Explain ----

function ExplainView({ m }: { m: ExplainMessage }) {
  if (m.state.status === "loading") {
    return (
      <p className="flex items-center gap-2 text-[15px] text-muted-foreground" data-testid="explain-loading">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" />
        Explaining {m.underlying}…
      </p>
    )
  }
  return <ExplainDone m={m} state={m.state} />
}

function ExplainDone({ m, state }: { m: ExplainMessage; state: Extract<ExplainMessage["state"], { status: "done" }> }) {
  const [more, setMore] = useState(false)
  const { explanation: e, model, unreachable } = state
  return (
    <div className="space-y-2" data-testid="chat-explain">
      <p className="text-[15px] leading-7" data-testid="chat-explain-text">
        {e.whatsOff}
      </p>
      {more && (
        <div className="space-y-2 text-sm leading-6 text-muted-foreground" data-testid="chat-explain-more">
          <p>{e.whyItMatters}</p>
          {e.safeToIgnore && <p>{e.safeToIgnore}</p>}
        </div>
      )}
      <SourceLinks sources={m.sources ?? []} />
      <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-subtle">
        <button
          type="button"
          aria-expanded={more}
          onClick={() => setMore((x) => !x)}
          className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          data-testid="chat-explain-toggle"
        >
          {more ? "Less detail" : "Why it matters"}
        </button>
        <span aria-hidden="true">·</span>
        <span data-testid="explain-source">{e.source === "llm" ? `AI explanation (${model})` : "Rule-based explanation"}</span>
        <span aria-hidden="true">·</span>
        <span data-testid="explain-data-source">{DATA_SOURCE_LABEL[m.source]}</span>
        {unreachable && <span data-testid="explain-unreachable">· The explain service was unreachable, so this text was built in your browser.</span>}
      </p>
    </div>
  )
}

// ---- The intent ----

function PlanView({ m, s, latest, inlinePanel }: { m: PlanMessage; s: Session; latest: boolean; inlinePanel: boolean }) {
  useSyncExternalStore(subscribePosted, getPosted)
  const d = m.draft
  const u = d.underlying
  const allow = d.decision.kind === "allow"
  if (!latest && d.status === "drafted") {
    return (
      <p className="text-sm text-subtle" data-testid="plan-replaced">
        An earlier intent for {u} was replaced by the one below.
      </p>
    )
  }
  return (
    <div className="space-y-4">
      {latest && inlinePanel && <ResultPanel plan={m} />}
      <DraftCard
        draft={d}
        source={m.source}
        why={intentWhy(d, m.cited ?? (d.status === "drafted" ? (s.sources ?? []) : []))}
        onApprove={() => decidePlan(s.id, m.id, d, "approved", m.source)}
        onReject={() => decidePlan(s.id, m.id, d, "rejected", m.source)}
        actions={latest && d.status === "drafted" ? <Adjust sessionId={s.id} /> : undefined}
      >
        {d.status === "drafted" && allow && approvalLost(d.id) && (
          <p className="text-sm text-muted-foreground" data-testid={`draft-restate-${u}`}>
            The approval token is missing (page reloaded or the post failed). Say “fix it” to state the intent again.
          </p>
        )}
        {d.status === "approved" &&
          allow &&
          (approvalRecorded(d.id) || m.exec ? (
            <ExecutePanel
              draft={d}
              source={m.source}
              done={m.exec}
              onDone={({ audit, ...result }) =>
                updateSession(s.id, (x) =>
                  patchMessage<PlanMessage>(x, m.id, (p) => ({ ...p, exec: result, auditSeq: audit?.sequenceNumber }), Date.now()),
                )
              }
            />
          ) : (
            <p className="text-sm text-muted-foreground" data-testid={`draft-unrecorded-${u}`}>
              The server has not recorded this approval yet, so Execute is unavailable.
            </p>
          ))}
        {m.exec && <AuditLink seq={m.auditSeq} filled={m.exec.ok && m.exec.status !== "error"} />}
      </DraftCard>
    </div>
  )
}

function Adjust({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState("15")
  if (!open) {
    return (
      <Button className="h-9 rounded-full px-4" variant="secondary" onClick={() => setOpen(true)} data-testid="chat-adjust">
        Adjust
      </Button>
    )
  }
  const n = Number(value)
  return (
    <form
      className="flex w-full flex-wrap items-center gap-2 pt-1 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        if (n > 0) stateFix(sessionId, n)
      }}
    >
      <label htmlFor="chat-adjust-input" className="font-medium">
        Testnet order size (USD)
      </label>
      <Input
        id="chat-adjust-input"
        type="number"
        min="0"
        step="any"
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-8 w-28"
        data-testid="chat-adjust-input"
      />
      <Button size="sm" type="submit" disabled={!(n > 0)} data-testid="chat-adjust-submit">
        Restate intent
      </Button>
      <span className="basis-full text-muted-foreground">States a new intent at this notional instead of the full drift gap. M6 still checks it.</span>
    </form>
  )
}

// The audit topic of this server, read once per page from GET /api/audit.
let topicRequest: Promise<string | null> | null = null
function auditTopic(): Promise<string | null> {
  topicRequest ??= fetch("/api/audit")
    .then((r) => (r.ok ? (r.json() as Promise<AuditResponse>) : null))
    .then((d) => (d?.configured ? d.topicId : null))
    .catch(() => null)
  return topicRequest
}

function AuditLink({ seq, filled }: { seq?: number; filled: boolean }) {
  const [topic, setTopic] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    void auditTopic().then((t) => live && setTopic(t))
    return () => {
      live = false
    }
  }, [])
  if (!filled) return null
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm" data-testid="chat-audit">
      {seq !== undefined ? <span>Recorded on the Hedera testnet audit log as #{seq}.</span> : <span>No audit row came back for this order.</span>}
      {topic ? (
        <a
          href={hashscanTopicUrl(topic)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent underline-offset-4 hover:underline"
          data-testid="chat-audit-link"
        >
          View on HashScan
        </a>
      ) : (
        topic === null && <span className="text-muted-foreground">Hedera audit is not configured on this server.</span>
      )}
    </p>
  )
}
