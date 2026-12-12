import { useEffect, useState, useSyncExternalStore } from "react"
import { fetchEnsIdentity } from "./ens"
import { getAuthState, subscribeAuth } from "./wallet"
import type { WalletSession } from "./walletSession"

// What the account is called on screen: its email (Privy), its ENS name, or "Wallet 1". Never the raw address.
export function useAccountName(wallet: WalletSession | null): string {
  const [ens, setEns] = useState<{ address: string; name: string | null } | null>(null)
  useEffect(() => {
    if (!wallet || wallet.label) return
    let live = true
    fetchEnsIdentity(wallet.address).then(
      (id) => live && setEns({ address: wallet.address, name: id?.name ?? null }),
      () => live && setEns({ address: wallet.address, name: null }),
    )
    return () => {
      live = false
    }
  }, [wallet])
  if (!wallet) return ""
  return wallet.label ?? (ens?.address === wallet.address && ens.name ? ens.name : "Wallet 1")
}

// False until sign-in can start (Privy still loading): sign-in buttons show a spinner and stay disabled.
export const useSignInReady = () => useSyncExternalStore(subscribeAuth, getAuthState) === "ready"
