import { useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react"
import { Check, KeyRound, OctagonX, ShieldCheck } from "lucide-react"
import { getSessionKeys, revokeSessionKey, subscribeSessionKeys } from "@/lib/audit/postEvent"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatUsd } from "@/lib/hedge"
import { useFreeze } from "@/lib/useFreeze"
import { DEFAULT_POLICY_CONFIG } from "@/lib/policy/config"
import { DEFAULT_PERMISSIONS, DRIFT_MAX_PCT, DRIFT_MIN_PCT, loadPermissions, savePermissions, type Permissions } from "@/lib/permissions"

const server = DEFAULT_POLICY_CONFIG

// Settings → Permissions: the basic hedge rules, editable. They only tighten the server's M6 caps, and the chat
// uses them on the next check (drift threshold, caps, allowed coins).
export function PermissionsCard() {
  const [p, setP] = useState<Permissions>(loadPermissions)
  const [saved, setSaved] = useState(false)
  const edit = (patch: Partial<Permissions>) => {
    setSaved(false)
    setP((x) => ({ ...x, ...patch }))
  }
  const toggleCoin = (c: string) => edit({ coins: p.coins.includes(c) ? p.coins.filter((x) => x !== c) : [...p.coins, c] })

  function submit(e: FormEvent) {
    e.preventDefault()
    setP(savePermissions(p))
    setSaved(true)
  }

  return (
    <section className="space-y-4 rounded-2xl border border-raised bg-panel/60 p-5" aria-labelledby="perm-title" data-testid="permissions">
      <div className="flex items-start gap-3">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div>
          <h2 id="perm-title" className="font-medium">
            Permissions
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            What the agent may do for you. Caps can only go below the limits ({formatUsd(server.maxOrderUsd)} per order, {formatUsd(server.maxDayUsd)} per
            day), and every order is checked against them again.
          </p>
        </div>
      </div>
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Per-order cap (USD)" hint={`up to ${formatUsd(server.maxOrderUsd)}`}>
            <Input
              type="number"
              min={0}
              max={server.maxOrderUsd}
              step={10}
              value={p.maxOrderUsd}
              onChange={(e) => edit({ maxOrderUsd: e.target.valueAsNumber })}
              data-testid="perm-order"
            />
          </Field>
          <Field label="Per-day cap (USD)" hint={`up to ${formatUsd(server.maxDayUsd)}`}>
            <Input
              type="number"
              min={0}
              max={server.maxDayUsd}
              step={50}
              value={p.maxDayUsd}
              onChange={(e) => edit({ maxDayUsd: e.target.valueAsNumber })}
              data-testid="perm-day"
            />
          </Field>
          <Field label="Drift threshold (%)" hint={`${DRIFT_MIN_PCT}–${DRIFT_MAX_PCT}%, default ${DEFAULT_PERMISSIONS.driftPct}%`}>
            <Input
              type="number"
              min={DRIFT_MIN_PCT}
              max={DRIFT_MAX_PCT}
              step={0.5}
              value={p.driftPct}
              onChange={(e) => edit({ driftPct: e.target.valueAsNumber })}
              data-testid="perm-drift"
            />
          </Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Allowed coins</legend>
          <div className="flex flex-wrap gap-2">
            {server.markets.map((c) => {
              const on = p.coins.includes(c)
              return (
                <button
                  key={c}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggleCoin(c)}
                  data-testid={`perm-coin-${c}`}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-figure text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
                    on ? "border-accent/50 bg-accent/10 text-foreground" : "border-raised text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {on && <Check className="size-3 text-accent" aria-hidden="true" />}
                  {c}
                </button>
              )
            })}
          </div>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Approval mode</legend>
          <label className="flex items-start gap-2.5 rounded-xl border border-accent/40 bg-accent/5 px-3.5 py-2.5 text-sm">
            <input type="radio" name="approval" checked readOnly className="mt-1 accent-[var(--accent)]" />
            <span>
              <span className="font-medium">Always ask</span>
              <span className="block text-muted-foreground">Each move needs its own single-use approval, scoped to that intent and expiring.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-xl border border-raised px-3.5 py-2.5 text-sm text-muted-foreground">
            <input type="radio" name="approval" disabled className="mt-1" />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                Auto within caps, testnet only
                <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-normal">Coming soon</span>
              </span>
              <span className="block">Moves inside your caps would run without a prompt. Until then, Midbook always asks.</span>
            </span>
          </label>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" data-testid="perm-save">
            Save permissions
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => edit(DEFAULT_PERMISSIONS)}>
            Reset to defaults
          </Button>
          <span role="status" className="text-sm text-status-healthy" data-testid="perm-saved">
            {saved ? "Saved. The next chat check uses these rules." : ""}
          </span>
        </div>
      </form>
    </section>
  )
}

function Field({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </label>
  )
}

// The emergency freeze lives on the server: while it is on, /api/execute refuses every order. If the server cannot be
// reached the card says so and shows frozen, because nothing can be confirmed.
export function FreezeCard() {
  const { view, set, busy, refusal } = useFreeze()
  // Held only until the request is sent: never stored, never logged.
  const [token, setToken] = useState("")
  const frozen = view === null || view.frozen
  // Only offer Unfreeze when the server said it is frozen. When its state is unknown the safe action is Freeze.
  const unfreeze = view !== null && view.known && view.frozen
  const state = view === null ? "Checking the server…" : !view.known ? "Unknown: the server could not be reached. Treated as frozen." : view.frozen ? "Frozen. The server refuses every order." : "Not frozen."
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const sent = token
    setToken("")
    void set(!unfreeze, unfreeze ? sent : undefined)
  }
  return (
    <section className="space-y-3 rounded-2xl border border-raised bg-panel/60 p-5" aria-labelledby="freeze-title" data-testid="freeze">
      <div className="flex items-start gap-3">
        <OctagonX className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div>
          <h2 id="freeze-title" className="font-medium">
            Emergency freeze
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Stops all execution on the server until you unfreeze it. It survives a restart.</p>
        </div>
      </div>
      <form className="flex flex-wrap items-center gap-3" onSubmit={submit}>
        <span role="status" className={`text-sm ${frozen ? "text-destructive" : "text-status-healthy"}`} data-testid="freeze-state">
          {state}
        </span>
        {unfreeze && (
          <Input
            type="password"
            autoComplete="off"
            aria-label="Admin token"
            placeholder="Admin token"
            className="h-8 w-48"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            data-testid="freeze-token"
          />
        )}
        {view !== null && (
          <Button size="sm" variant="outline" type="submit" disabled={busy} data-testid="freeze-toggle">
            {unfreeze ? "Unfreeze" : "Freeze"}
          </Button>
        )}
      </form>
      {refusal && (
        <p role="alert" className="text-sm text-destructive" data-testid="freeze-error">
          {refusal === "unfreeze_disabled" ? "Unfreeze is disabled on this server. The operator unfreezes on the host." : "Wrong admin token."}
        </p>
      )}
    </section>
  )
}

const minutesLeft = (t: number, now: number) => Math.max(0, Math.ceil((t - now) / 60_000))

// The session keys this page holds: one per stated intent, single use, scoped to that one order, gone after 10
// minutes. Revoke rejects the intent on the server, so the key can never be used.
export function SessionKeys() {
  const keys = useSyncExternalStore(subscribeSessionKeys, getSessionKeys)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000)
    return () => clearInterval(t)
  }, [])
  const live = keys.filter((k) => k.expiresAt > now)
  return (
    <section className="space-y-3 rounded-2xl border border-raised bg-panel/60 p-5" aria-labelledby="keys-title" data-testid="session-keys">
      <div className="flex items-start gap-3">
        <KeyRound className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div>
          <h2 id="keys-title" className="font-medium">
            Active session keys
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Each one is single use, works for one order only, and expires in 10 minutes.</p>
        </div>
      </div>
      {live.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="session-keys-empty">
          None open. The agent asks for one when it states a move.
        </p>
      ) : (
        <ul className="divide-y divide-border/70">
          {live.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm" data-testid="session-key">
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {k.draft.side === "sell" ? "Sell" : "Buy"} {k.draft.size} {k.draft.market}-PERP
                </span>
                <span className="block text-xs text-muted-foreground">
                  {formatUsd(k.draft.notionalUsd)} · single use · expires in {minutesLeft(k.expiresAt, now)} min
                </span>
              </span>
              <Button size="sm" variant="outline" onClick={() => void revokeSessionKey(k.id)} data-testid="session-key-revoke">
                Revoke
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
