// Minimal, dependency-free parsing of RSS/Atom feeds and article HTML from the allowlisted outlets. Everything
// fetched is untrusted text: tags are stripped, entities decoded once, whitespace collapsed and lengths capped.
// Nothing is executed or rendered as HTML; the reply carries plain strings only.

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", copy: "©", reg: "®", trade: "™", euro: "€", pound: "£",
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (whole, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : ""
    }
    return NAMED[e.toLowerCase()] ?? whole
  })
}

const unwrapCdata = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")

// HTML or XML text to one line of plain text. Script, style and comments go with their content.
export function toText(s: string, max: number): string {
  const text = decodeEntities(
    unwrapCdata(s)
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|template|svg|iframe)\b[\s\S]*?<\/\1\s*>/gi, " ")
      .replace(/<[^>]*>/g, " "),
  )
    // Control characters become spaces; invisible format characters (zero-width, bidi overrides, soft hyphens) go.
    .replace(/[\p{Cc}\u2028\u2029]/gu, " ")
    .replace(/\p{Cf}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

// The first <tag>…</tag> (namespaced names allowed, e.g. dc:date) inside `block`.
function tag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}\\s*>`, "i").exec(block)
  return m ? m[1] : null
}

// An Atom <link href="…"/> (rel alternate or none).
function atomLink(block: string): string | null {
  for (const m of block.matchAll(/<link\b([^>]*)\/?>/gi)) {
    const attrs = m[1]
    const rel = /\brel\s*=\s*["']([^"']*)["']/i.exec(attrs)?.[1]
    const href = /\bhref\s*=\s*["']([^"']*)["']/i.exec(attrs)?.[1]
    if (href && (!rel || rel === "alternate")) return decodeEntities(href)
  }
  return null
}

export type RawFeedItem = { title: string; link: string; publishedAt: string | null; summary: string; image: string | null }

// The item's picture: media:content, media:thumbnail, an image enclosure, or the first <img> in the body. https only.
function itemImage(block: string): string | null {
  const candidates = [
    ...block.matchAll(/<(?:media:content|media:thumbnail)\b[^>]*\burl\s*=\s*["']([^"']+)["'][^>]*>/gi),
    ...block.matchAll(/<enclosure\b(?=[^>]*\btype\s*=\s*["']image\/)[^>]*\burl\s*=\s*["']([^"']+)["'][^>]*>/gi),
    ...unwrapCdata(block).matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi),
  ]
  for (const m of candidates) {
    const url = decodeEntities(m[1]).trim()
    if (/^https:\/\/[^\s"'<>]+$/.test(url) && url.length <= 1000) return url
  }
  return null
}

export const MAX_TITLE = 200
export const MAX_SUMMARY = 300

const isoDate = (s: string | null) => {
  if (!s) return null
  const t = Date.parse(toText(s, 64))
  return Number.isFinite(t) ? new Date(t).toISOString() : null
}

// Items from an RSS 2.0 (<item>) or Atom (<entry>) document, in feed order. Items without a title or link are dropped.
export function parseFeed(xml: string): RawFeedItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi)].map((m) => m[2])
  const items: RawFeedItem[] = []
  for (const b of blocks) {
    const title = toText(tag(b, "title") ?? "", MAX_TITLE)
    const rawLink = tag(b, "link")
    const link = rawLink !== null && rawLink.trim() ? toText(rawLink, 2000) : atomLink(b)
    if (!title || !link) continue
    const date = tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date")
    const summary = toText(tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content:encoded") ?? tag(b, "content") ?? "", MAX_SUMMARY)
    items.push({ title, link, publishedAt: isoDate(date), summary, image: itemImage(b) })
  }
  return items
}

export const MAX_EXCERPT = 1500
// Paragraphs shorter than this are usually captions, bylines or buttons.
const MIN_PARAGRAPH = 40

function metaContent(html: string, key: string): string | null {
  for (const m of html.matchAll(/<meta\b([^>]*)>/gi)) {
    const attrs = m[1]
    const name = /\b(?:property|name)\s*=\s*["']([^"']*)["']/i.exec(attrs)?.[1]
    if (name?.toLowerCase() !== key) continue
    const content = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(attrs)
    if (content) return content[1] ?? content[2]
  }
  return null
}

// Title and a plain-text excerpt from an article page: og:title (else <title>), then the body's paragraphs
// (else the og/meta description), capped at 1,500 characters.
export function parseArticle(html: string): { title: string; excerpt: string } {
  const head = html.slice(0, 200_000)
  const title = toText(metaContent(head, "og:title") ?? tag(head, "title") ?? "", MAX_TITLE)
  const body = html.replace(/<(script|style|noscript|template|svg|iframe)\b[\s\S]*?<\/\1\s*>/gi, " ")
  const paragraphs: string[] = []
  let length = 0
  for (const m of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi)) {
    const p = toText(m[1], MAX_EXCERPT)
    if (p.length < MIN_PARAGRAPH) continue
    paragraphs.push(p)
    length += p.length + 1
    if (length >= MAX_EXCERPT) break
  }
  const fallback = metaContent(head, "og:description") ?? metaContent(head, "description") ?? ""
  return { title, excerpt: toText(paragraphs.length ? paragraphs.join(" ") : fallback, MAX_EXCERPT) }
}
