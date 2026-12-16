import { ADDRESS_RE } from "./hyperliquid"
import { readWalletSession } from "./walletSession"

// label: the ENS name it was added by, when it was added as one.
export type WatchEntry = { address: string; included: boolean; label?: string }

export const STORAGE_KEY = "midbook.watchlist"
export const CLUSTER_NAME_KEY = "midbook.cluster.name"

// The cluster belongs to the signed-in wallet (its own key) or, with no wallet, to demo mode (the original key).
export const watchlistKey = () => {
  const w = readWalletSession()
  return w ? `${STORAGE_KEY}:${w.userId ?? w.address.toLowerCase()}` : STORAGE_KEY
}
export const clusterNameKey = () => {
  const w = readWalletSession()
  return w ? `${CLUSTER_NAME_KEY}:${w.userId ?? w.address.toLowerCase()}` : CLUSTER_NAME_KEY
}
export const INVALID_ADDRESS = "Invalid address. Expected 0x followed by 40 hex characters."

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

export type AddResult = { ok: true; list: WatchEntry[] } | { ok: false; error: string }

export const DUPLICATE_ADDRESS = "Already in your watchlist"

// A duplicate (any hex case) is refused with a message: the already-saved form and tick state stay.
export function addAddress(list: WatchEntry[], input: string): AddResult {
  const address = input.trim()
  if (!ADDRESS_RE.test(address)) return { ok: false, error: INVALID_ADDRESS }
  if (list.some((e) => same(e.address, address))) return { ok: false, error: DUPLICATE_ADDRESS }
  return { ok: true, list: [...list, { address, included: true }] }
}

export const removeAddress = (list: WatchEntry[], address: string) =>
  list.filter((e) => !same(e.address, address))

export const setIncluded = (list: WatchEntry[], address: string, included: boolean) =>
  list.map((e) => (same(e.address, address) ? { ...e, included } : e))

// Saves an alias (at most 24 characters). A blank one clears it, so the ENS name or "Wallet N" shows again.
export const setLabel = (list: WatchEntry[], address: string, label: string) =>
  list.map((e) => {
    if (!same(e.address, address)) return e
    const next = label.trim().slice(0, 24)
    return { address: e.address, included: e.included, ...(next ? { label: next } : {}) }
  })

// Anything unreadable in storage is dropped rather than repaired.
export function parseWatchlist(raw: string | null): WatchEntry[] {
  if (raw === null) return []
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(data)) return []
  let list: WatchEntry[] = []
  for (const e of data) {
    if (typeof e?.address !== "string" || typeof e?.included !== "boolean") continue
    const r = addAddress(list, e.address)
    if (r.ok) list = [...list, { address: e.address.trim(), included: e.included, ...(typeof e.label === "string" && e.label.length <= 255 ? { label: e.label } : {}) }]
  }
  return list
}

// A public Hyperliquid basis trader (spot HYPE and UBTC long, perps short), read-only, and a public Uniswap v3
// USDC/WETH LP for the LP page (not counted in Portfolio totals). Someone who is not signed in and has no list yet
// sees them first, so every page opens on real data. Removing them leaves the list empty.
export const DEMO_WALLET = "0x6e25e5d971bda9799f7a5242f4720b5b3f939200"
export const DEMO_LP_WALLET = "0x325444763a6c569c53e20a39c7426d2890710cab"
export const DEMO_LABEL = "Demo wallet"

export function initialList(): WatchEntry[] {
  const raw = localStorage.getItem(watchlistKey())
  // Signed out with nothing saved, or an empty list left by an earlier visit: the demo book.
  if (!readWalletSession() && parseWatchlist(raw).length === 0)
    return [
      { address: DEMO_WALLET, included: true, label: DEMO_LABEL },
      { address: DEMO_LP_WALLET, included: false, label: "Demo LP wallet" },
    ]
  return parseWatchlist(raw)
}

const DEMOS = new Set([DEMO_WALLET, DEMO_LP_WALLET])
export const isDemoAddress = (address: string) => DEMOS.has(address.toLowerCase())
export const isDemoList = (list: WatchEntry[]) => list.length > 0 && list.some((e) => e.address.toLowerCase() === DEMO_WALLET) && list.every((e) => isDemoAddress(e.address))

// The demo wallets stay in the list but stop counting once a wallet of the user's own is ticked.
export const hideDemos = (list: WatchEntry[]) => list.map((e) => (isDemoAddress(e.address) ? { ...e, included: false } : e))
