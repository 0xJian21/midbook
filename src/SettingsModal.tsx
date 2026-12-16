import { useState, useSyncExternalStore, type ReactNode } from "react"
import { Link, useSearchParams } from "react-router"
import { Blocks, Bot, CreditCard, Layers, LoaderCircle, LogOut, Moon, Palette, ShieldCheck, UserRound, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ConsolePage, ListItem } from "@/ConsoleModal"
import { FreezeCard, PermissionsCard, SessionKeys } from "@/PermissionsCard"
import { PluginsPanel } from "@/PluginsPanel"
import { StrategiesPanel } from "@/StrategiesPanel"
import { useAccountName, useSignInReady } from "@/lib/useAccount"
import { useAgentEns } from "@/lib/useAgentEns"
import { ensAppUrl } from "@/lib/ens"
import { clearStored, getSessions, subscribeSessions } from "@/lib/chatStore"
import { formatUsd } from "@/lib/hedge"
import { shortAddress } from "@/lib/format"
import { WalletBadge } from "@/WalletSwitcher"
import { DEFAULT_POLICY_CONFIG } from "@/lib/policy/config"
import { getWallet, logIn, signOut, subscribeWallet } from "@/lib/wallet"
import { parseWatchlist, watchlistKey } from "@/lib/watchlist"

// One settings page (v6; a modal before), after [02]: Account, Permissions, Plugins, Strategies, Billing and Appearance on the left,
// the section on the right. /app/settings?s=<section>; Plugins takes ?c=<plugin>, Strategies ?id=<strategy>.
export const SECTIONS = [
  { id: "account", label: "Account", icon: UserRound },
  { id: "billing", label: "Billing", icon: CreditCard },
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "agent", label: "Agent", icon: Bot },
  { id: "permissions", label: "Permissions", icon: ShieldCheck },
  { id: "plugins", label: "Plugins", icon: Blocks },
  { id: "strategies", label: "Strategies", icon: Layers },
] as const satisfies readonly { id: string; label: string; icon: LucideIcon }[]
type SectionId = (typeof SECTIONS)[number]["id"]
// A rule under these: the groups of [02].
const BREAK_AFTER = new Set<SectionId>(["billing", "appearance"])

export function SettingsModal() {
  const [params, setParams] = useSearchParams()
  const raw = params.get("s")
  const section: SectionId = SECTIONS.find((x) => x.id === raw)?.id ?? "account"
  const go = (s: SectionId, extra: Record<string, string> = {}) => setParams({ s, ...extra }, { replace: true })
  const sub = (key: string, v: string | null) =>
    setParams(
      (p) => {
        if (v) p.set(key, v)
        else p.delete(key)
        return p
      },
      { replace: true },
    )

  const list = (
    <ul className="flex flex-col gap-0.5" data-testid="settings-nav">
      {SECTIONS.map(({ id, label, icon: Icon }) => (
        <li key={id} className={BREAK_AFTER.has(id) ? "mb-2 border-b border-border pb-2" : undefined}>
          <ListItem
            selected={section === id}
            onSelect={() => go(id)}
            icon={<Icon className="size-4 shrink-0" aria-hidden="true" />}
            label={label}
            testId={`settings-nav-${id}`}
          />
        </li>
      ))}
    </ul>
  )

  const detail =
    section === "plugins" ? (
      <PluginsPanel picked={params.get("c")} onPick={(id) => sub("c", id)} />
    ) : section === "strategies" ? (
      <StrategiesPanel picked={params.get("id")} onPick={(id) => sub("id", id)} onPermissions={() => go("permissions")} />
    ) : (
      <div className="space-y-5 p-5 sm:p-6" data-testid={`settings-${section}`}>
        {section !== "permissions" && <h2 className="text-lg font-semibold">{SECTIONS.find((x) => x.id === section)!.label}</h2>}
        {section === "account" && <Account />}
        {section === "permissions" && (
          <>
            <FreezeCard />
            <PermissionsCard />
            <SessionKeys />
          </>
        )}
        {section === "agent" && <AgentCard />}
        {section === "billing" && <Billing />}
        {section === "appearance" && <Appearance />}
      </div>
    )

  return (
    <ConsolePage
      title="Settings"
      description="Your account, what the agent may do, and what it connects to."
      list={list}
      detail={detail}
      showDetail={raw !== null}
      onBack={() => setParams({}, { replace: true })}
      testId="settings-modal"
    />
  )
}

// The agent card (ENS on Sepolia): every value is read live from the name's resolver through /api/ens?agent=1.
// Nothing here is hard-coded; while asking it says so, and a name that does not resolve says that.
const AGENT_RECORD_LABEL = { description: "Description", url: "URL", permissions: "Permissions" } as const
function AgentCard() {
  const a = useAgentEns()
  if (a === undefined)
    return (
      <p className="text-sm text-muted-foreground" data-testid="agent-card-loading">
        Resolving the agent's ENS name…
      </p>
    )
  if (a === null)
    return (
      <p className="rounded-xl border border-raised p-4 text-sm text-muted-foreground" data-testid="agent-card-unresolved">
        The agent's ENS name did not resolve just now, so no identity is shown. Nothing is filled in by hand.
      </p>
    )
  return (
    <div className="space-y-4" data-testid="agent-card">
      <Card title="Identity">
        <p className="text-lg font-semibold" data-testid="agent-card-name">
          {a.name}
        </p>
        <p className="text-sm text-muted-foreground">
          ENS on {a.network === "sepolia" ? "Sepolia testnet" : "Ethereum"}, resolved live
          {a.address ? (
            <>
              {" "}
              to <span className="font-figure text-foreground" data-testid="agent-card-address">{`${a.address.slice(0, 6)}…${a.address.slice(-4)}`}</span>
            </>
          ) : null}
          .
        </p>
        <a href={ensAppUrl(a)} target="_blank" rel="noopener noreferrer" className="text-sm text-accent underline-offset-4 hover:underline">
          Open {a.name} in the ENS app
        </a>
      </Card>
      <Card title="Agent card (ENS text records)" testId="agent-card-records">
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[10rem_1fr]">
          {(Object.keys(AGENT_RECORD_LABEL) as (keyof typeof AGENT_RECORD_LABEL)[]).map((k) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{AGENT_RECORD_LABEL[k]}</dt>
              <dd className="break-words" data-testid={`agent-card-record-${k}`}>
                {a.records[k] ?? <span className="text-muted-foreground">Not set on the name yet</span>}
              </dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">
          These records make the agent discoverable: an agent marketplace or another agent can read what Midbook does, where it runs, where its audit log
          is and what it is allowed to do, straight from its name.
        </p>
      </Card>
      <Card title="Next">
        <p className="text-sm text-muted-foreground">Each user gets their own subname (for example alice.midbook.eth) as their agent's ID, with the same records.</p>
      </Card>
    </div>
  )
}

function Card({ title, children, testId }: { title: string; children: ReactNode; testId?: string }) {
  return (
    <section className="space-y-3 rounded-2xl border border-raised bg-panel/60 p-5" data-testid={testId}>
      <h3 className="font-medium">{title}</h3>
      {children}
    </section>
  )
}

function Account() {
  const wallet = useSyncExternalStore(subscribeWallet, getWallet)
  const name = useAccountName(wallet)
  const [watchlist] = useState(() => parseWatchlist(localStorage.getItem(watchlistKey())))
  const sessions = useSyncExternalStore(subscribeSessions, getSessions)
  const ens = useAgentEns()
  const signInReady = useSignInReady()
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  return (
    <>
      <Card title={wallet ? "Signed in" : "Sign in"} testId="settings-signin">
        {wallet ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="size-2 rounded-full bg-status-healthy" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
            <Button size="sm" variant="outline" onClick={signOut}>
              <LogOut className="size-4" aria-hidden="true" /> Sign out
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">Sign in with email or a wallet. No gas, and Midbook never holds your keys.</p>
            <Button size="sm" disabled={!signInReady} onClick={() => logIn().catch((e: unknown) => setError(e instanceof Error ? e.message.split("\n")[0] : "Sign-in failed."))}>
              {!signInReady && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              Sign in
            </Button>
            {error && <p className="text-sm text-status-breached">{error}</p>}
          </div>
        )}
        <p className="text-xs text-muted-foreground">Chats stay in this browser, kept per account.</p>
      </Card>

      <Card title="Wallets in your book">
        {watchlist.length === 0 ? (
          <p className="text-sm text-muted-foreground">No wallets yet.</p>
        ) : (
          <ul className="space-y-1 text-sm" data-testid="settings-watchlist">
            {watchlist.map((w, i) => (
              <li key={w.address} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-medium">{w.label ?? `Wallet ${i + 1}`}</span>
                <span className="font-mono text-xs text-muted-foreground">{shortAddress(w.address)}</span>
                <WalletBadge signed={!!wallet && wallet.address.toLowerCase() === w.address.toLowerCase()} />
                <span className="text-muted-foreground">{w.included ? "counted" : "not counted"}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="flex gap-4 text-sm">
          <Link to="/app/portfolio" className="text-accent underline-offset-4 hover:underline">
            Manage in Portfolio
          </Link>
          <Link to="/app/portfolio?demo=1" className="text-accent underline-offset-4 hover:underline" data-testid="settings-view-demo">
            View demo
          </Link>
        </div>
      </Card>

      {ens && (
        <Card title="Agent identity">
          <p className="text-sm" data-testid="settings-ens">
            Midbook · {ens.name}
            {ens.network === "sepolia" && <span className="text-muted-foreground"> · ENS on Sepolia testnet</span>}
          </p>
          {Object.keys(ens.records).length > 0 && (
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[auto_1fr]" data-testid="settings-ens-records">
              {Object.entries(ens.records).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          )}
          <a href={ensAppUrl(ens)} target="_blank" rel="noopener noreferrer" className="text-sm text-accent underline-offset-4 hover:underline">
            Open in the ENS app
          </a>
        </Card>
      )}

      <Card title="Chat history">
        <p className="text-sm text-muted-foreground">
          {sessions.length} saved {sessions.length === 1 ? "chat" : "chats"} in this browser.
        </p>
        {confirm ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Delete every chat in this browser?</span>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                clearStored()
                setConfirm(false)
              }}
              data-testid="settings-clear-confirm"
            >
              Delete all
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirm(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="outline" disabled={sessions.length === 0} onClick={() => setConfirm(true)} data-testid="settings-clear">
            Clear chat history
          </Button>
        )}
      </Card>
    </>
  )
}

function Billing() {
  const p = DEFAULT_POLICY_CONFIG
  return (
    <>
      <Card title="Plan" testId="settings-plan">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold">Free</span>
          <span className="rounded-full bg-status-drifting/15 px-2.5 py-0.5 text-xs text-status-drifting">Testnet</span>
        </div>
        <ul className="space-y-1.5 text-sm text-muted-foreground">
          <li>Reads across every venue, no limit.</li>
          <li>Each chat has a token budget; the agent says when it runs out.</li>
          <li>
            Orders run on Hyperliquid testnet, up to {formatUsd(p.maxOrderUsd)} each and {formatUsd(p.maxDayUsd)} a day. No Midbook fee.
          </li>
        </ul>
      </Card>
    </>
  )
}

function Appearance() {
  return (
    <Card title="Theme" testId="settings-theme">
      <div className="flex flex-wrap gap-3">
        <span className="flex items-center gap-2 rounded-xl border border-accent/50 bg-accent/10 px-4 py-3 text-sm font-medium">
          <Moon className="size-4 text-accent" aria-hidden="true" /> Dark
        </span>
      </div>
      <p className="text-sm text-muted-foreground">Animations follow your system's reduced-motion setting.</p>
    </Card>
  )
}
