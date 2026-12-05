import { expect, test, type Page } from "@playwright/test"
import { SMALL_ADDRESS, smallClearinghouse, smallMeta, smallSpot } from "./fixtures/draft"
import { mockAuditPosting } from "./fixtures/mock-audit"
import { mockInfo } from "./fixtures/mock-info"

// Track 3: attach news sources in chat. Everything external is mocked: /api/news/*, the Hyperliquid info API,
// /api/explain (it echoes the sources it was sent, like the real route's "Sources: …" line), audit, quote and ENS.
const ETH_ITEM = {
  title: "ETH ETF outflows hit $400M as basis trades unwind",
  url: "https://www.coindesk.com/markets/2026/12/05/eth-etf-outflows-hit-400m",
  publishedAt: "2026-12-05T08:00:00.000Z",
  source: "coindesk",
  sourceName: "CoinDesk",
  summary: "Spot ether funds saw their largest weekly outflow since launch.",
}
const BTC_ITEM = {
  title: "Bitcoin miners sell into the rally",
  url: "https://www.coindesk.com/markets/2026/12/05/bitcoin-miners-sell",
  publishedAt: "2026-12-05T07:00:00.000Z",
  source: "coindesk",
  sourceName: "CoinDesk",
  summary: "Hashprice fell again.",
}
const DECRYPT_ITEM = {
  title: "Ethereum staking queue clears",
  url: "https://decrypt.co/350001/ethereum-staking-queue-clears",
  publishedAt: "2026-12-04T22:00:00.000Z",
  source: "decrypt",
  sourceName: "Decrypt",
  summary: "Validators can exit faster.",
}

const json = (status: number, body: unknown) => ({ status, contentType: "application/json", body: JSON.stringify(body) })

async function mockAll(page: Page) {
  await mockInfo(page, { clearinghouseState: smallClearinghouse, spotClearinghouseState: smallSpot, metaAndAssetCtxs: smallMeta })
  const explainBodies: { input: { sources?: { title: string; sourceName: string }[] } }[] = []
  await page.route("**/api/explain", (route) => {
    const body = route.request().postDataJSON() as (typeof explainBodies)[number]
    explainBodies.push(body)
    const cited = body.input.sources ?? []
    return route.fulfill({
      json: {
        whatsOff: "ETH drift is +30.00%, over the 2% threshold, so ETH is under-hedged.",
        whyItMatters: `About $90.00 of ETH is not offset by the short.${cited.length ? ` Sources: ${cited.map((s) => `${s.sourceName}: “${s.title}”`).join("; ")}.` : ""}`,
        safeToIgnore: "",
        source: "template",
      },
    })
  })
  await page.route("**/api/execute-preview**", (route) => route.fulfill({ json: { ok: true, mid: 3012.5, size: 0.0299 } }))
  await page.route("**/api/quote**", (route) => route.fulfill(json(502, { ok: false, error: "rpc_failed" })))
  await page.route("**/api/ens**", (route) => route.fulfill(json(502, { ok: false, error: "rpc_failed" })))
  await mockAuditPosting(page)
  const feeds: string[] = []
  await page.route("**/api/news/feed**", (route) => {
    const source = new URL(route.request().url()).searchParams.get("source") ?? ""
    feeds.push(source)
    if (source === "coindesk") return route.fulfill(json(200, { ok: true, fetchedAt: 1, items: [ETH_ITEM, BTC_ITEM] }))
    if (source === "decrypt") return route.fulfill(json(200, { ok: true, fetchedAt: 1, items: [DECRYPT_ITEM] }))
    return route.fulfill(json(502, { ok: false, error: "upstream_failed" }))
  })
  const articles: string[] = []
  await page.route("**/api/news/article**", (route) => {
    const url = new URL(route.request().url()).searchParams.get("url") ?? ""
    articles.push(url)
    if (url === DECRYPT_ITEM.url) {
      return route.fulfill(
        json(200, { ok: true, article: { title: DECRYPT_ITEM.title, url, source: "decrypt", sourceName: "Decrypt", excerpt: "Ethereum validators can exit faster." } }),
      )
    }
    return route.fulfill(json(502, { ok: false, error: "upstream_failed" }))
  })
  return { explainBodies, feeds, articles }
}

async function send(page: Page, text: string) {
  await page.getByLabel("Message Midbook").fill(text)
  await page.getByRole("button", { name: "Send" }).click()
}

async function startChat(page: Page) {
  await page.goto("/app")
  await send(page, SMALL_ADDRESS)
  await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
}

const CITE = "CoinDesk: “ETH ETF outflows hit $400M as basis trades unwind” (Dec 5)"

test("attach from a feed: chip, cited explanation, intent why, remove, reload keeps it", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { explainBodies } = await mockAll(page)
  await startChat(page)
  // Before any source: the why is the drift alone, and the explain request carried no sources.
  await expect(page.getByTestId("draft-why-ETH")).toHaveText("Why: drift +30.00% over the 2% threshold")
  expect(explainBodies[0].input.sources).toBeUndefined()
  await expect(page.getByTestId("source-chips")).toHaveCount(0)

  await page.getByRole("button", { name: "Attach source" }).click()
  const dialog = page.getByRole("dialog", { name: "Attach a news source" })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole("tab", { name: "From a feed" })).toHaveAttribute("aria-selected", "true")
  const items = dialog.getByTestId("attach-feed-item")
  await expect(items).toHaveCount(2)
  await expect(items.first()).toContainText(ETH_ITEM.title)
  await expect(items.first()).toContainText(ETH_ITEM.summary)
  await items.first().click()
  await expect(dialog).toHaveCount(0)

  const chip = page.getByTestId("source-chip")
  await expect(chip).toHaveCount(1)
  await expect(chip).toContainText("CoinDesk")
  await expect(chip).toContainText(ETH_ITEM.title)
  const link = chip.getByRole("link")
  await expect(link).toHaveAttribute("href", ETH_ITEM.url)
  await expect(link).toHaveAttribute("target", "_blank")
  await expect(link).toHaveAttribute("rel", "noopener noreferrer")

  // The drafted intent's why cites the attached story at once.
  await expect(page.getByTestId("draft-why-ETH")).toHaveText(`Why: drift +30.00% over the 2% threshold · citing ${CITE}`)

  // Re-running explain sends the source and shows it under the answer.
  await send(page, "explain")
  await expect(page.getByTestId("chat-explain")).toHaveCount(2)
  expect(explainBodies.at(-1)!.input.sources).toEqual([
    { title: ETH_ITEM.title, url: ETH_ITEM.url, sourceName: "CoinDesk", excerpt: ETH_ITEM.summary, publishedAt: ETH_ITEM.publishedAt },
  ])
  const latest = page.getByTestId("chat-explain").last()
  await expect(latest.getByTestId("explain-source-link")).toHaveText(CITE)
  await expect(latest.getByTestId("explain-source-link")).toHaveAttribute("rel", "noopener noreferrer")
  await latest.getByTestId("chat-explain-toggle").click()
  await expect(latest.getByTestId("chat-explain-more")).toContainText(`Sources: CoinDesk: “${ETH_ITEM.title}”`)
  // The first explanation, from before the attach, has no sources row.
  await expect(page.getByTestId("chat-explain").first().getByTestId("explain-sources")).toHaveCount(0)

  // A reload keeps the chip, the cited explanation and the why.
  await page.reload()
  await expect(page.getByTestId("source-chip")).toHaveCount(1)
  await expect(page.getByTestId("chat-explain").last().getByTestId("explain-source-link")).toHaveText(CITE)
  await expect(page.getByTestId("draft-why-ETH")).toContainText(CITE)

  // An already-attached story shows as attached in the feed.
  await page.getByRole("button", { name: "Attach source" }).click()
  await expect(page.getByTestId("attach-feed-item").first()).toBeDisabled()
  await expect(page.getByTestId("attach-feed-item").first()).toContainText("Attached")
  await page.keyboard.press("Escape")

  // Remove: the chip goes, the drafted why drops the citation, and it stays removed after a reload.
  await page.getByRole("button", { name: `Remove source: ${ETH_ITEM.title}` }).click()
  await expect(page.getByTestId("source-chips")).toHaveCount(0)
  await expect(page.getByTestId("draft-why-ETH")).toHaveText("Why: drift +30.00% over the 2% threshold")
  await page.reload()
  await expect(page.getByTestId("draft-card-ETH")).toBeVisible()
  await expect(page.getByTestId("source-chips")).toHaveCount(0)
})

test("paste a URL: a disallowed link is refused before any request; an allowed one attaches", async ({ page }) => {
  const { articles } = await mockAll(page)
  await startChat(page)
  await page.getByRole("button", { name: "Attach source" }).click()
  const dialog = page.getByRole("dialog", { name: "Attach a news source" })
  await dialog.getByRole("tab", { name: "Paste a URL" }).click()
  const input = dialog.getByLabel("Article link")

  await input.fill("https://example.com/eth-crash")
  await dialog.getByRole("button", { name: "Attach" }).click()
  await expect(dialog.getByTestId("attach-url-error")).toHaveText("Only CoinDesk, The Block, Decrypt and Cointelegraph links for now")
  await input.fill("http://www.coindesk.com/a")
  await dialog.getByRole("button", { name: "Attach" }).click()
  await expect(dialog.getByTestId("attach-url-error")).toHaveText("Only CoinDesk, The Block, Decrypt and Cointelegraph links for now")
  expect(articles).toEqual([])

  // CoinDesk will not serve its article pages: the same story is taken from the CoinDesk feed instead.
  await input.fill(`${ETH_ITEM.url}?utm_source=x`)
  await dialog.getByRole("button", { name: "Attach" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId("source-chip")).toContainText(ETH_ITEM.title)

  // A story in neither the article route nor the feed is an honest error.
  await page.getByRole("button", { name: "Attach source" }).click()
  await dialog.getByRole("tab", { name: "Paste a URL" }).click()
  await input.fill("https://www.coindesk.com/policy/2026/12/05/not-in-feed")
  await dialog.getByRole("button", { name: "Attach" }).click()
  await expect(dialog.getByTestId("attach-url-error")).toHaveText("CoinDesk would not serve that article. Pick it from the CoinDesk feed instead.")

  // Decrypt serves the article itself.
  await input.fill(DECRYPT_ITEM.url)
  await dialog.getByRole("button", { name: "Attach" }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page.getByTestId("source-chip")).toHaveCount(2)
  await expect(page.getByTestId("source-chip").nth(1)).toContainText("Decrypt")
  await expect(page.getByTestId("draft-why-ETH")).toContainText("Decrypt: “Ethereum staking queue clears”")
})

test("the feed tab switches outlets and shows a failed feed honestly with Retry", async ({ page }) => {
  await mockAll(page)
  await startChat(page)
  await page.getByRole("button", { name: "Attach source" }).click()
  const dialog = page.getByRole("dialog", { name: "Attach a news source" })
  await dialog.getByTestId("attach-outlet-theblock").click()
  await expect(dialog.getByTestId("attach-feed-error")).toContainText("The outlet did not answer.")
  await expect(dialog.getByRole("button", { name: "Retry" })).toBeVisible()
  await dialog.getByTestId("attach-outlet-decrypt").click()
  await expect(dialog.getByTestId("attach-feed-item")).toHaveText([/Ethereum staking queue clears/])
})

test("390px: the dialog and the chips fit without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await mockAll(page)
  await startChat(page)
  await page.getByRole("button", { name: "Attach source" }).click()
  await expect(page.getByTestId("attach-feed-item")).toHaveCount(2)
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(await overflow()).toBe(0)
  await page.getByTestId("attach-feed-item").first().click()
  await expect(page.getByTestId("source-chip")).toBeVisible()
  expect(await overflow()).toBe(0)
})

test("Plugins: News is read-only and live, and its Test shows the latest headline", async ({ page }) => {
  await page.route("**/api/news/feed**", (route) => route.fulfill(json(200, { ok: true, fetchedAt: 1, items: [ETH_ITEM] })))
  await page.goto("/app/plugins?c=news")
  await expect(page.getByTestId("plugin-status-news")).toHaveText("Read-only")
  await expect(page.getByTestId("plugin-card-news")).toContainText("Read RSS")
  await page.getByTestId("plugin-test-news").click()
  await expect(page.getByTestId("plugin-result-news")).toContainText(`CoinDesk: ${ETH_ITEM.title}`)
})
