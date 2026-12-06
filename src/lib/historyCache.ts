import { fetchHistory } from "./hyperliquid"
import type { History, Range } from "./history"
import { DEMO_WALLET, initialList, isDemoList } from "./watchlist"

// Net PnL pages a wallet's funding and fills, which takes seconds on a busy wallet. A finished history is kept
// in localStorage for an hour and one request per wallet and range is shared, so opening Portfolio again, or
// after the app warmed it up, shows the figure at once. Only public Hyperliquid data is stored.
const KEY = "midbook.history.v1"
const TTL_MS = 60 * 60_000

type Store = Record<string, History>
const id = (address: string, range: Range) => `${address.toLowerCase()}:${range}`

function read(): Store {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}")
    return data && typeof data === "object" ? (data as Store) : {}
  } catch {
    return {}
  }
}

export function cachedHistories(address: string, now = Date.now()): History[] {
  const store = read()
  return (["7D", "30D", "All"] as const).flatMap((r) => {
    const h = store[id(address, r)]
    return h && now - h.fetchedAt < TTL_MS ? [h] : []
  })
}

const inFlight = new Map<string, Promise<History>>()

// The fetch itself is never aborted: a caller that stops waiting just ignores the answer, which still lands in
// the cache for the next one.
export function loadHistory(address: string, range: Range, now: number): Promise<History> {
  const k = id(address, range)
  const pending = inFlight.get(k)
  if (pending) return pending
  const p = fetchHistory(address, new AbortController().signal, range, now).then(
    (h) => {
      inFlight.delete(k)
      const store = read()
      const fresh = Object.fromEntries(Object.entries(store).filter(([, v]) => Date.now() - v.fetchedAt < TTL_MS))
      localStorage.setItem(KEY, JSON.stringify({ ...fresh, [k]: h }))
      return h
    },
    (e: unknown) => {
      inFlight.delete(k)
      throw e
    },
  )
  inFlight.set(k, p)
  return p
}

// Logged out with only the demo wallet: start its Net PnL as soon as the site opens (landing or app), so
// Portfolio has it by the time someone gets there. A failure is ignored here: Portfolio asks again and says so.
export function warmDemoWallet() {
  if (isDemoList(initialList())) loadHistory(DEMO_WALLET, "30D", Date.now()).catch(() => {})
}
