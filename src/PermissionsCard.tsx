import { useState, type FormEvent, type ReactNode } from "react"
import { Check, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { formatUsd } from "@/lib/hedge"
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
            Your hedge rules. They can only tighten this server's caps ({formatUsd(server.maxOrderUsd)} per order, {formatUsd(server.maxDayUsd)} per
            day), and the server still checks its own on every execute.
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
              <span className="font-medium">Ask every time</span>
              <span className="block text-muted-foreground">Each move needs its own single-use approval, scoped to that intent and expiring.</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 rounded-xl border border-raised px-3.5 py-2.5 text-sm text-muted-foreground">
            <input type="radio" name="approval" disabled className="mt-1" />
            <span>
              <span className="font-medium">Auto within caps</span>
              <span className="block">Not built. Midbook never moves without your approval.</span>
            </span>
          </label>
        </fieldset>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" data-testid="perm-save">
            Save permissions
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={() => edit(DEFAULT_PERMISSIONS)}>
            Reset to server defaults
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
