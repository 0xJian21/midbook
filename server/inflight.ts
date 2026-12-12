// Concurrent callers for one key share one upstream request; the entry is dropped when it settles, so this is
// not a cache (the routes' TTL caches stay in front of it).
export function inflight<T>(pending: Map<string, Promise<T>>, key: string, run: () => Promise<T>): Promise<T> {
  let p = pending.get(key)
  if (!p) {
    p = run().finally(() => pending.delete(key))
    pending.set(key, p)
  }
  return p
}
