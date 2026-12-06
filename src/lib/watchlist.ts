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

// A public Hyperliquid basis trader (spot HYPE and UBTC long, perps short), read-only. Someone who is not signed
// in and has no list yet sees it first, so Portfolio opens on real data. Removing it leaves the list empty.
export const DEMO_WALLET = "0x6e25e5d971bda9799f7a5242f4720b5b3f939200"
export const DEMO_LABEL = "Demo wallet"

export function initialList(): WatchEntry[] {
  const raw = localStorage.getItem(watchlistKey())
  if (raw === null && !readWalletSession()) return [{ address: DEMO_WALLET, included: true, label: DEMO_LABEL }]
  return parseWatchlist(raw)
}

export const isDemoList = (list: WatchEntry[]) => list.length === 1 && list[0].address.toLowerCase() === DEMO_WALLET
