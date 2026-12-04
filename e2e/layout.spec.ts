import { expect, test, type Page } from "@playwright/test"
import { ADDRESS, clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockInfo } from "./fixtures/mock-info"

test.use({ viewport: { width: 1440, height: 900 } })

const targets = [
  { name: "demo", url: "/app?demo=1", explain: "explain-ETH" },
  { name: "live fixture", url: `/app?address=${ADDRESS}`, explain: "explain-HYPE" },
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
  await page.goto("/app?demo=1")
  const draft = page.getByTestId("draft-btn-ETH")
  await expect(draft).toBeVisible()
  await expect(draft).toHaveAttribute("aria-label", "Draft")
  await expect(draft).toHaveAttribute("title", "Draft")
  const m = await measure(page, "draft-btn-ETH")
  expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth)
  expect(m.btnRight).toBeLessThanOrEqual(m.containerRight)
  expect(m.btnWidth).toBeLessThan(48)
})
