import { expect, test, type Page, type Route } from "@playwright/test"
import { DEMO_PORTFOLIO } from "../src/lib/demo"
import { mockAuditPosting } from "./fixtures/mock-audit"

// v4 Track 2: the model-backed chat. POST /api/chat is mocked with the NDJSON events the server streams; nothing
// reaches OpenRouter, Hyperliquid, Polymarket or Hedera.
const ndjson = (events: object[]) => (route: Route) =>
  route.fulfill({ status: 200, headers: { "content-type": "application/x-ndjson" }, body: events.map((e) => JSON.stringify(e)).join("\n") + "\n" })

async function mockRest(page: Page) {
  await page.route("**/api/**", (route) => route.fulfill({ status: 503, json: { ok: false, error: "upstream_failed" } }))
  await page.route("https://api.hyperliquid.xyz/**", (route) => route.abort())
  await page.route("**/api/execute-preview**", (route) => route.fulfill({ json: { ok: true, mid: 100.5, size: 0.99 } }))
  return mockAuditPosting(page)
}

test("a typed question: the mascot thinks, tool cards land one by one, the answer opens, then the intent card", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const posts = await mockRest(page)
  const bodies: Record<string, unknown>[] = []
  await page.route("**/api/chat", (route) => {
    bodies.push(route.request().postDataJSON())
    return ndjson([
      { type: "tool", id: "a", name: "get_positions", title: "Reading Hyperliquid positions", status: "running" },
      { type: "tool", id: "a", name: "get_positions", title: "Reading Hyperliquid positions", status: "ok", result: "3 perps, 4 spot balances", detail: ["Grouped hedges: SOL drifted"], data: { portfolio: DEMO_PORTFOLIO } },
      { type: "tool", id: "b", name: "get_funding", title: "Checking funding", status: "running" },
      { type: "tool", id: "b", name: "get_funding", title: "Checking funding", status: "ok", result: "SOL: mark $100, funding 8.8% a year", detail: [] },
      { type: "intent", underlying: "SOL", notionalUsd: null },
      { type: "answer", text: "Your SOL hedge has drifted past 2%. I drafted a small short to bring it back.", model: "test/model" },
      { type: "done", tokens: 900 },
    ])(route)
  })
  await page.goto("/app")
  await page.getByLabel("Message Midbook").fill("Check my hedge")
  await page.getByRole("button", { name: "Send" }).click()

  await expect(page.getByTestId("agent-thinking")).toBeVisible()
  await expect(page.getByTestId("agent-step")).toHaveCount(2)
  await expect(page.getByTestId("agent-step").first()).toContainText("Reading Hyperliquid positions3 perps, 4 spot balances")
  await expect(page.getByTestId("agent-answer")).toHaveText("Your SOL hedge has drifted past 2%. I drafted a small short to bring it back.")
  await expect(page.getByTestId("agent-thinking")).toHaveCount(0)
  // The intent goes through the normal card: M6 policy, single-use approval.
  await expect(page.getByTestId("draft-card-SOL")).toBeVisible()
  await expect(page.getByTestId("draft-rule-SOL")).toContainText("within caps")
  await expect.poll(() => posts.map((p) => p.kind)).toEqual(["drafted"])

  // What went to the server: the turn, the signed-in wallet, the user's rules. No picture, no key.
  const body = bodies[0] as { turns: { role: string; content: string }[]; context: { address: string; rules: { maxOrderUsd: number } } }
  expect(body.turns).toEqual([{ role: "user", content: "Check my hedge" }])
  expect(body.context.address).toBe("0x00000000000000000000000000000000000000a1")
  expect(body.context.rules.maxOrderUsd).toBe(500)

  // A second turn carries the first answer as context.
  await page.getByLabel("Message Midbook").fill("Thanks")
  await page.getByRole("button", { name: "Send" }).click()
  await expect.poll(() => bodies.length).toBe(2)
  expect((bodies[1] as { turns: unknown[] }).turns).toHaveLength(3)
})

test("the calculator event opens the hedge calculator inline; a token cap says so plainly", async ({ page }) => {
  await mockRest(page)
  let n = 0
  await page.route("**/api/chat", (route) =>
    n++ === 0
      ? ndjson([
          { type: "tool", id: "c", name: "hedge_calculator", title: "Opening the hedge calculator", status: "running" },
          { type: "tool", id: "c", name: "hedge_calculator", title: "Opening the hedge calculator", status: "ok", result: "BTC perp short plus a Polymarket leg", detail: [] },
          { type: "calculator", underlying: "BTC", side: "short", sizeUsd: 250, marketId: null },
          { type: "answer", text: "Here is the calculator.", model: "test/model" },
          { type: "done", tokens: 100 },
        ])(route)
      : route.fulfill({ status: 429, json: { ok: false, error: "token_cap" } }),
  )
  await page.goto("/app")
  await page.getByLabel("Message Midbook").fill("Hedge BTC with Polymarket")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByTestId("chat-calculator")).toBeVisible()
  await expect(page.getByTestId("ph-notional")).toHaveValue("250")
  await page.getByLabel("Message Midbook").fill("more")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByTestId("agent-error")).toHaveText("This chat has used its allowance. Start a new chat to keep going.")
})

test("the agent reads the first counted wallet in your book before the sign-in wallet", async ({ page }) => {
  const book = "0x00000000000000000000000000000000000000b2"
  await page.addInitScript(
    (a) => localStorage.setItem("midbook.watchlist:0x00000000000000000000000000000000000000a1", JSON.stringify([{ address: a, included: true, label: "Main" }])),
    book,
  )
  const bodies: { context: { address: string } }[] = []
  await page.route("**/api/chat", (route) => {
    bodies.push(route.request().postDataJSON())
    return ndjson([{ type: "answer", text: "Read.", model: "test/model" }, { type: "done", tokens: 10 }])(route)
  })
  await page.goto("/app")
  await page.getByLabel("Message Midbook").fill("How is my book?")
  await page.getByRole("button", { name: "Send" }).click()
  await expect(page.getByTestId("agent-answer")).toHaveText("Read.")
  expect(bodies[0].context.address).toBe(book)
})
