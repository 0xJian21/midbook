import { expect, test, type Page } from "@playwright/test"
import { ADDRESS, clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockInfo } from "./fixtures/mock-info"

test.use({ viewport: { width: 1440, height: 900 } })

const targets = [
  { name: "demo", url: "/app/portfolio?demo=1&tab=positions", explain: "explain-ETH" },
  { name: "live fixture", url: `/app/portfolio?tab=positions&address=${ADDRESS}`, explain: "explain-HYPE" },
]

async function measure(page: Page, explainId: string) {
  const table = page.getByRole("heading", { name: "Hedge groups" }).locator("xpath=following-sibling::*[1]")
  const container = table.locator("xpath=descendant-or-self::*[@data-slot='table-container']").first()
  await expect(container).toBeVisible()
  return container.evaluate((el, id) => {
    const c = el.getBoundingClientRect()
    const rect = (e: Element | null) => e!.getBoundingClientRect()
    const first = el.querySelector("tbody tr td")
    const underlying = el.querySelector("thead th")
    const actions = el.querySelector("thead th:last-child")
    const btn = el.querySelector(`[data-testid="${id}"]`)
    return {
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      containerLeft: c.left,
      containerRight: c.right,
      underlyingLeft: rect(underlying).left,
      firstCellLeft: rect(first).left,
      btnRight: rect(btn).right,
      btnWidth: rect(btn).width,
      actionsWidth: rect(actions).width,
    }
  }, explainId)
}

for (const t of targets) {
  test(`hedge groups table fits at 1440 (${t.name})`, async ({ page }) => {
    await mockInfo(page, {
      clearinghouseState: clearinghouse,
      spotClearinghouseState: spot,
      metaAndAssetCtxs: meta,
    })
    await page.goto(t.url)
    await expect(page.getByRole("heading", { name: "Hedge groups" })).toBeVisible()
    const m = await measure(page, t.explain)
    expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth)
    expect(m.underlyingLeft).toBeGreaterThanOrEqual(Math.max(0, m.containerLeft))
    expect(m.firstCellLeft).toBeGreaterThanOrEqual(Math.max(0, m.containerLeft))
    expect(m.btnRight).toBeLessThanOrEqual(m.containerRight)
    // Room for a second icon button (button + gap) inside the fixed actions column.
    expect(m.btnWidth * 2 + 8).toBeLessThanOrEqual(m.actionsWidth)
  })
}

test("draft icon button sits in the actions column at 1440 (demo)", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1&tab=positions")
  const draft = page.getByTestId("draft-btn-ETH")
  await expect(draft).toBeVisible()
  await expect(draft).toHaveAttribute("aria-label", "State intent")
  await expect(draft).toHaveAttribute("title", "State intent")
  const m = await measure(page, "draft-btn-ETH")
  expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth)
  expect(m.btnRight).toBeLessThanOrEqual(m.containerRight)
  expect(m.btnWidth).toBeLessThan(48)
})

test.describe("390px viewport (demo)", () => {
  test.use({ viewport: { width: 390, height: 800 } })

  test("hedge groups table scrolls inside its wrapper, the page does not", async ({ page }) => {
    await page.goto("/app/portfolio?demo=1&tab=positions")
    const wrap = page.getByTestId("hedge-groups-table")
    await expect(wrap).toBeVisible()
    const doc = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }))
    expect(doc.scroll).toBeLessThanOrEqual(doc.client)
    const m = await wrap.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }))
    expect(m.client).toBeLessThan(m.scroll)

    await wrap.evaluate((el) => el.scrollTo({ left: el.scrollWidth }))
    const pos = await wrap.evaluate((el) => ({
      scrolled: el.scrollLeft,
      wrapLeft: el.getBoundingClientRect().left,
      thLeft: el.querySelector("thead th")!.getBoundingClientRect().left,
      tdLeft: el.querySelector("tbody tr td")!.getBoundingClientRect().left,
    }))
    expect(pos.scrolled).toBeGreaterThan(0)
    expect(Math.abs(pos.thLeft - pos.wrapLeft)).toBeLessThanOrEqual(1)
    expect(Math.abs(pos.tdLeft - pos.wrapLeft)).toBeLessThanOrEqual(1)
    await expect(page.getByTestId("group-ETH").locator("td").first()).toBeVisible()
  })
})
