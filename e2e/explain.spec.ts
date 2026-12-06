import { expect, test, type Page } from "@playwright/test"
import { ADDRESS, clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockInfo } from "./fixtures/mock-info"

// ETH is the drifted group: spot 30000 vs perp short 21000, drift +30%, liq +10%.
const llm = {
  whatsOff: "ETH drift is 30.00%, far over the 2% threshold.",
  whyItMatters: "About $9,000.00 of ETH is not offset by the short.",
  safeToIgnore: "Funding paid of $3.20 is small.",
  source: "llm",
  model: "anthropic/claude-haiku-5.5",
}

test.beforeEach(async ({ page }) => {
  await mockInfo(page, {
    clearinghouseState: clearinghouse,
    spotClearinghouseState: spot,
    metaAndAssetCtxs: meta,
  })
  await page.goto(`/app/portfolio?tab=positions&address=${ADDRESS}`)
  await expect(page.getByRole("heading", { name: "Hedge groups" })).toBeVisible()
})

// Mocks POST /api/explain and returns the request bodies it saw.
async function mockExplain(page: Page, respond: Parameters<Page["route"]>[1]) {
  const bodies: string[] = []
  await page.route("**/api/explain", (route, request) => {
    bodies.push(request.postData() ?? "")
    return respond(route, request)
  })
  return bodies
}

test("explains the drifted group with the llm result", async ({ page }) => {
  const bodies = await mockExplain(page, (route) => route.fulfill({ json: llm }))
  await page.getByTestId("explain-ETH").click()

  const panel = page.getByTestId("explain-panel")
  await expect(panel).toContainText("Explain: ETH")
  await expect(panel.getByRole("heading", { name: "What's off" })).toBeVisible()
  await expect(panel.getByRole("heading", { name: "Why it matters" })).toBeVisible()
  await expect(panel.getByRole("heading", { name: "Safe to ignore" })).toBeVisible()
  await expect(panel).toContainText(llm.whatsOff)
  await expect(panel).toContainText(llm.whyItMatters)
  await expect(panel).toContainText(llm.safeToIgnore)
  await expect(page.getByTestId("explain-source")).toHaveText(
    "AI explanation (anthropic/claude-haiku-5.5)",
  )
  await expect(page.getByTestId("explain-unreachable")).toHaveCount(0)

  expect(bodies).toHaveLength(1)
  const { input } = JSON.parse(bodies[0])
  expect(input).toMatchObject({
    underlying: "ETH",
    spotNotionalUsd: 30000,
    perpShortNotionalUsd: 21000,
    markUsd: 3000,
    hedged: true,
    driftAlert: true,
    liqAlert: true,
    thresholds: { driftPct: 2, liqDistancePct: 25 },
  })
  expect(input.netPnl.lendingYieldUsd).toEqual({ value: null, status: "not available" })
  expect(input.netPnl.netPnlUsd.value).toBeNull()
  expect(input.account).toMatchObject({ accountValueUsd: 98765.43, marginUsedUsd: 11111.11 })
  expect(input.driftPct).toBeCloseTo(30)
  expect(input.liqDistancePct).toBeCloseTo(10)
  expect(bodies[0]).not.toMatch(/key|sk-|bearer|OPENROUTER/i)
})

test("shows a loading state while the request is pending", async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((r) => (release = r))
  await mockExplain(page, async (route) => {
    await gate
    await route.fulfill({ json: llm })
  })
  await page.getByTestId("explain-ETH").click()
  await expect(page.getByTestId("explain-loading")).toBeVisible()
  await expect(page.getByTestId("explain-ETH")).toBeDisabled()
  release()
  await expect(page.getByTestId("explain-panel")).toBeVisible()
})

test("a template result from the server is labelled rule-based", async ({ page }) => {
  await mockExplain(page, (route) =>
    route.fulfill({
      json: {
        whatsOff: "Drift is +30.00%, over the 2% threshold.",
        whyItMatters: "About $9,000.00 of ETH is not offset.",
        safeToIgnore: "Funding is +8.76% annualized.",
        source: "template",
      },
    }),
  )
  await page.getByTestId("explain-ETH").click()
  await expect(page.getByTestId("explain-source")).toHaveText("Rule-based explanation")
  await expect(page.getByTestId("explain-unreachable")).toHaveCount(0)
})

test("falls back to the browser template when the endpoint fails", async ({ page }) => {
  await mockExplain(page, (route) => route.fulfill({ status: 500, body: "boom" }))
  await page.getByTestId("explain-ETH").click()

  const panel = page.getByTestId("explain-panel")
  await expect(page.getByTestId("explain-source")).toHaveText("Rule-based explanation")
  await expect(page.getByTestId("explain-unreachable")).toContainText("unreachable")
  await expect(panel).toContainText("+30.00%")
  await expect(panel).toContainText("$30,000.00")
  await expect(panel).toContainText("$21,000.00")
  await expect(panel).not.toContainText("boom")
})

test("renders model text as plain text, not HTML", async ({ page }) => {
  await mockExplain(page, (route) =>
    route.fulfill({ json: { ...llm, whatsOff: '<img src=x onerror="window.pwned=1"> 30.00%' } }),
  )
  await page.getByTestId("explain-ETH").click()
  await expect(page.getByTestId("explain-panel")).toContainText('<img src=x onerror="window.pwned=1">')
  await expect(page.getByTestId("explain-panel").locator("img")).toHaveCount(0)
})
