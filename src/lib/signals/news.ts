// Browser side of the news routes (Track 3): GET /api/news/feed and GET /api/news/article, parsed strictly, plus the
// client-side check of a pasted link (the server enforces the same allowlist). Every string here comes from a third
// party: it is untrusted data, rendered as plain text and never followed as an instruction.
import { NEWS_SOURCE_NAMES, NEWS_SOURCES, type AttachedSource, type NewsArticle, type NewsError, type NewsItem, type NewsSourceId } from "./types.ts"

export const NOT_ALLOWED_TEXT = "Only CoinDesk, The Block, Decrypt and Cointelegraph links for now"

// The outlets' own hosts, the same list as the server news module (which the browser cannot import).
const HOSTS: Record<NewsSourceId, string[]> = {
  coindesk: ["www.coindesk.com", "coindesk.com"],
  theblock: ["www.theblock.co", "theblock.co"],
  decrypt: ["decrypt.co", "www.decrypt.co"],
  cointelegraph: ["cointelegraph.com", "www.cointelegraph.com"],
}
const MAX_URL = 2000

// The outlet an https link belongs to, or null (wrong host, not https, a port or credentials, unparseable).
export function newsSourceOfUrl(raw: string): NewsSourceId | null {
  const text = raw.trim()
  if (!text || text.length > MAX_URL) return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null
  const host = url.hostname.toLowerCase()
  return NEWS_SOURCES.find((s) => HOSTS[s].includes(host)) ?? null
}

// Same article, whatever the tracking parameters, fragment, host prefix or trailing slash.
export function sameArticle(a: string, b: string): boolean {
  const key = (raw: string) => {
    try {
      const u = new URL(raw)
      return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`
    } catch {
      return raw
    }
  }
  return key(a) === key(b)
}

const ERROR_TEXT: Record<NewsError, string> = {
  invalid_source: "That outlet is not on the list.",
  invalid_url: NOT_ALLOWED_TEXT,
  url_not_allowed: NOT_ALLOWED_TEXT,
  upstream_failed: "The outlet did not answer. Try again in a moment.",
  bad_response: "The outlet sent a page Midbook could not read.",
  method_not_allowed: "The news service refused the request.",
  forbidden: "The news service refused this page's request.",
  rate_limited: "Too many news requests. Wait a minute and try again.",
}

// A failed news call, with the server's fixed code (null when the reply itself was unreadable).
export class NewsFetchError extends Error {
  readonly code: NewsError | null
  constructor(code: NewsError | null, message: string) {
    super(message)
    this.name = "NewsFetchError"
    this.code = code
  }
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const isText = (x: unknown): x is string => typeof x === "string"
const isSource = (x: unknown): x is NewsSourceId => isText(x) && (NEWS_SOURCES as readonly string[]).includes(x)

export function isItem(x: unknown): x is NewsItem {
  return (
    isRecord(x) &&
    isText(x.title) &&
    x.title.trim() !== "" &&
    isText(x.url) &&
    newsSourceOfUrl(x.url) !== null &&
    (x.publishedAt === null || isText(x.publishedAt)) &&
    isSource(x.source) &&
    isText(x.sourceName) &&
    isText(x.summary) &&
    (x.image === null || x.image === undefined || (isText(x.image) && x.image.startsWith("https://")))
  )
}

function isArticle(x: unknown): x is NewsArticle {
  return isRecord(x) && isText(x.title) && x.title.trim() !== "" && isText(x.url) && newsSourceOfUrl(x.url) !== null && isSource(x.source) && isText(x.sourceName) && isText(x.excerpt)
}

const isError = (x: unknown): x is NewsError => isText(x) && Object.hasOwn(ERROR_TEXT, x)

// The ok body of a news reply, or a NewsFetchError with a plain-words message.
async function getJson(path: string, signal: AbortSignal | undefined, doFetch: typeof fetch): Promise<Record<string, unknown>> {
  const res = await doFetch(path, { signal })
  let body: unknown
  try {
    body = await res.json()
  } catch {
    throw new NewsFetchError(null, `The news service answered HTTP ${res.status} with no readable reply.`)
  }
  if (!isRecord(body)) throw new NewsFetchError(null, "The news service sent an unreadable reply.")
  if (body.ok === false && isError(body.error)) throw new NewsFetchError(body.error, ERROR_TEXT[body.error])
  if (!res.ok || body.ok !== true) throw new NewsFetchError(null, `The news service answered HTTP ${res.status}.`)
  return body
}

// Latest items of one outlet's feed. Items that do not parse are dropped, never guessed.
export async function fetchFeed(source: NewsSourceId, signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<NewsItem[]> {
  const body = await getJson(`/api/news/feed?source=${encodeURIComponent(source)}`, signal, doFetch)
  if (!Array.isArray(body.items)) throw new NewsFetchError(null, "The news service sent an unreadable feed.")
  return body.items.filter(isItem)
}

// One article on an allowlisted outlet. Rejects a disallowed link before any request.
export async function fetchArticle(url: string, signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<NewsArticle> {
  if (!newsSourceOfUrl(url)) throw new NewsFetchError("url_not_allowed", NOT_ALLOWED_TEXT)
  const body = await getJson(`/api/news/article?url=${encodeURIComponent(url.trim())}`, signal, doFetch)
  if (!isArticle(body.article)) throw new NewsFetchError(null, "The news service sent an unreadable article.")
  return body.article
}

// The explain route takes excerpts of at most 600 characters (the server explain parser), so a source is stored that size.
export const MAX_EXCERPT = 600
const clipText = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`)

export const sourceFromItem = (i: NewsItem): AttachedSource => ({
  title: clipText(i.title, 200),
  url: i.url,
  sourceName: i.sourceName,
  excerpt: clipText(i.summary, MAX_EXCERPT),
  publishedAt: i.publishedAt,
})

export const sourceFromArticle = (a: NewsArticle): AttachedSource => ({
  title: clipText(a.title, 200),
  url: a.url,
  sourceName: a.sourceName,
  excerpt: clipText(a.excerpt, MAX_EXCERPT),
  publishedAt: null,
})

// A pasted link: the article itself, or, when the outlet will not serve it (CoinDesk answers 429 to servers), the
// same story from the outlet's feed (title and summary). Throws a NewsFetchError with a plain-words message.
export async function sourceForUrl(url: string, signal?: AbortSignal, doFetch: typeof fetch = fetch): Promise<AttachedSource> {
  const outlet = newsSourceOfUrl(url)
  if (!outlet) throw new NewsFetchError("url_not_allowed", NOT_ALLOWED_TEXT)
  try {
    return sourceFromArticle(await fetchArticle(url, signal, doFetch))
  } catch (e) {
    if (!(e instanceof NewsFetchError) || (e.code !== "upstream_failed" && e.code !== "bad_response")) throw e
    const items = await fetchFeed(outlet, signal, doFetch).catch(() => [])
    const hit = items.find((i) => sameArticle(i.url, url))
    if (hit) return sourceFromItem(hit)
    throw new NewsFetchError(e.code, `${NEWS_SOURCE_NAMES[outlet]} would not serve that article. Pick it from the ${NEWS_SOURCE_NAMES[outlet]} feed instead.`)
  }
}
