import { useState, useSyncExternalStore } from "react"
import { LoaderCircle, LogOut, Wallet } from "lucide-react"
import { getWallet, logIn, signOut, subscribeWallet } from "@/lib/wallet"
import { useAccountName, useSignInReady } from "@/lib/useAccount"

type State = { busy: boolean; error: string | null }

// The sidebar's account row: sign in with a browser wallet (a signed nonce, checked here) or stay in demo mode.
export function WalletButton({ collapsed = false }: { collapsed?: boolean }) {
  const wallet = useSyncExternalStore(subscribeWallet, getWallet)
  const name = useAccountName(wallet)
  const ready = useSignInReady()
  const [state, setState] = useState<State>({ busy: false, error: null })

  async function connect() {
    setState({ busy: true, error: null })
    try {
      await logIn()
      setState({ busy: false, error: null })
    } catch (e) {
      // A refused request in the wallet is the user's choice, said plainly.
      const text = e instanceof Error ? e.message : "Sign-in failed."
      setState({ busy: false, error: /reject|denied|cancel/i.test(text) ? "You cancelled in the wallet." : text.split("\n")[0] })
    }
  }

  const row = `flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
    collapsed ? "justify-center" : ""
  }`

  if (wallet) {
    return (
      <div className="flex items-center gap-1" data-testid="wallet-session">
        <span className={`${row} min-w-0 flex-1 text-foreground`} title={`Signed in as ${name}`}>
          <span className="size-2 shrink-0 rounded-full bg-status-healthy" aria-hidden="true" />
          {!collapsed && <span className="truncate" data-testid="wallet-address">{name}</span>}
          {collapsed && <span className="sr-only">Signed in as {name}</span>}
        </span>
        {!collapsed && (
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out"
            title="Sign out"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-1">
      <button
        type="button"
        onClick={() => void connect()}
        disabled={state.busy || !ready}
        aria-busy={!ready || undefined}
        aria-label={collapsed ? "Sign in" : undefined}
        title={collapsed ? "Sign in" : undefined}
        className={`${row} border border-raised bg-raised/30 text-foreground hover:bg-raised disabled:opacity-60`}
        data-testid="wallet-connect"
      >
        {state.busy || !ready ? <LoaderCircle className="size-4 animate-spin text-accent" aria-hidden="true" /> : <Wallet className="size-4 text-accent" aria-hidden="true" />}
        {!collapsed && (!ready ? "Loading sign-in…" : state.busy ? "Check your wallet…" : "Sign in")}
      </button>
      {!collapsed && (
        <p role="status" className="px-1 text-xs text-subtle" data-testid="wallet-status">
          {state.error ?? "Email or wallet. No gas, no keys."}
        </p>
      )}
    </div>
  )
}
