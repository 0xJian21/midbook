import { ADDRESS_RE } from "./hyperliquid"

export type WatchEntry = { address: string; included: boolean }

export const STORAGE_KEY = "midbook.watchlist"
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
    if (r.ok) list = [...list, { address: e.address.trim(), included: e.included }]
  }
  return list
}
