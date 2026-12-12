// GET /api/news/feed and GET /api/news/article for the Vite dev server and the production server. Read-only GETs to a
// fixed allowlist of free crypto RSS outlets; the article route only fetches https URLs on those outlets' hosts (no
// SSRF: no other host, no redirect off the outlet, 1 MB and 8 s caps). Guards, before any fetch: the explain origin
// allowlist (a same-origin browser GET passes via `Sec-Fetch-Site: same-origin`) and one per-IP limit for both routes
// (MIDBOOK_NEWS_RATE_LIMIT, default 30, per MIDBOOK_NEWS_RATE_WINDOW_MS, default 60 s). Fixed error codes only.
import type { IncomingMessage, ServerResponse } from "node:http"
import type { NewsArticle, NewsItem } from "../../src/lib/signals/types.ts"
import type { RateWindows } from "../explain-guard.ts"
import { inflight } from "../inflight.ts"
import { fetchArticle, fetchFeed, isNewsSource, sourceOfUrl } from "../news/news.ts"
import { fail, sendReply, type Reply } from "./audit-route.ts"
import { guard } from "./execute-route.ts"

type Env = Record<string, string | undefined>
export type NewsOptions = { env: Env; fetch: typeof globalThis.fetch; offline?: boolean; now?: () => number }

const FEED_TTL_MS = 5 * 60_000
const ARTICLE_TTL_MS = 30 * 60_000
const MAX_CACHED = 200

const windows: RateWindows = new Map()
// Successes only, so a failed fetch is retried on the next request. Keys are validated input.
const feedCache = new Map<string, { at: number; items: NewsItem[] }>()
const articleCache = new Map<string, { at: number; article: NewsArticle }>()
const pendingFeeds = new Map<string, ReturnType<typeof fetchFeed>>()
const pendingArticles = new Map<string, ReturnType<typeof fetchArticle>>()

export const resetNewsForTests = () => {
  for (const m of [windows, feedCache, articleCache]) m.clear()
}

function store<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.size >= MAX_CACHED) cache.clear()
  cache.set(key, value)
}

const query = (url: string | undefined) => new URL(url ?? "", "http://x").searchParams

// GET /api/news/feed?source=coindesk|theblock|decrypt|cointelegraph. Offline (Playwright) never reaches the network.
export async function handleNewsFeed(req: { method?: string; url?: string }, { fetch: doFetch, offline = false, now = Date.now }: NewsOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  const source = query(req.url).get("source") ?? ""
  if (!isNewsSource(source)) return fail(400, "invalid_source")
  if (offline) return fail(502, "upstream_failed")
  const hit = feedCache.get(source)
  if (hit && now() - hit.at < FEED_TTL_MS) return { status: 200, json: { ok: true, items: hit.items, fetchedAt: hit.at } }
  const r = await inflight(pendingFeeds, source, () => fetchFeed(source, doFetch))
  if (!r.ok) return fail(502, r.error)
  const at = now()
  store(feedCache, source, { at, items: r.value })
  return { status: 200, json: { ok: true, items: r.value, fetchedAt: at } }
}

// GET /api/news/article?url=<https URL on an allowlisted outlet>.
export async function handleNewsArticle(req: { method?: string; url?: string }, { fetch: doFetch, offline = false, now = Date.now }: NewsOptions): Promise<Reply> {
  if (req.method !== "GET") return fail(405, "method_not_allowed")
  const raw = query(req.url).get("url")
  if (!raw) return fail(400, "invalid_url")
  const target = sourceOfUrl(raw)
  if (!target) return fail(400, "url_not_allowed")
  if (offline) return fail(502, "upstream_failed")
  const key = target.url.toString()
  const hit = articleCache.get(key)
  if (hit && now() - hit.at < ARTICLE_TTL_MS) return { status: 200, json: { ok: true, article: hit.article } }
  const r = await inflight(pendingArticles, key, () => fetchArticle(target.url, target.source, doFetch))
  if (!r.ok) return fail(502, r.error)
  store(articleCache, key, { at: now(), article: r.value })
  return { status: 200, json: { ok: true, article: r.value } }
}

const guardOpts = { windows, prefix: "MIDBOOK_NEWS", defaultLimit: 30, sameOriginGet: true }

export async function handleNewsFeedHttp(req: IncomingMessage, res: ServerResponse, opts: NewsOptions) {
  sendReply(req, res, guard(req, opts, guardOpts) ?? (await handleNewsFeed(req, opts)))
}

export async function handleNewsArticleHttp(req: IncomingMessage, res: ServerResponse, opts: NewsOptions) {
  sendReply(req, res, guard(req, opts, guardOpts) ?? (await handleNewsArticle(req, opts)))
}
