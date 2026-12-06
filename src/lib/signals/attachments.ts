// Feed items as chat attachments (v4): what a ticked signal carries into the next message.
import type { ChatAttachment } from "../chatClient"
import { headlineOdds } from "./polymarket"
import type { NewsItem, TrendingMarket, TrendingToken } from "./types"

export const newsAttachment = (i: NewsItem): ChatAttachment => ({ kind: "news", title: i.title, sourceName: i.sourceName, url: i.url, excerpt: i.summary.slice(0, 600), image: i.image })
export function marketAttachment(m: TrendingMarket): ChatAttachment {
  const o = headlineOdds(m)
  return { kind: "market", id: m.id, question: m.question, outcome: o.outcome, price: o.price, url: m.url, image: m.image ?? null }
}
export const tokenAttachment = (t: TrendingToken): ChatAttachment => ({ kind: "token", id: t.id, symbol: t.symbol, name: t.name, priceUsd: t.priceUsd, change24h: t.change24h, image: t.image })
