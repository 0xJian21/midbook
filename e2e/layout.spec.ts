import { expect, test } from "@playwright/test"
import { ADDRESS, clearinghouse, meta, spot } from "./fixtures/hedge"
import { mockInfo } from "./fixtures/mock-info"

test.use({ viewport: { width: 1440, height: 900 } })

const targets = [
  { name: "demo", url: "/app/portfolio?demo=1&tab=positions", explain: "explain-ETH" },
  { name: "live fixture", url: `/app/portfolio?tab=positions&address=${ADDRESS}`, explain: "explain-HYPE" },
]

for (const t of targets) {
  test(`hedge group rows fit at 1440 (${t.name})`, async ({ page }) => {
    await mockInfo(page, {
      clearinghouseState: clearinghouse,
      spotClearinghouseState: spot,
      metaAndAssetCtxs: meta,
    })
    await page.goto(t.url)
    const table = page.getByTestId("hedge-groups-table")
    await expect(table).toBeVisible()
    await expect(page.getByTestId("hedge-group-row").first()).toBeVisible()
    const m = await table.evaluate((el, id) => {
      const c = el.getBoundingClientRect()
      const btn = el.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
      return { scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, right: c.right, btnRight: btn.right, btnWidth: btn.width }
    }, t.explain)
    expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth)
    expect(m.btnRight).toBeLessThanOrEqual(m.right)
    expect(m.btnWidth).toBe(32)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440)
  })
}

test("draft icon button sits in the actions column at 1440 (demo)", async ({ page }) => {
  await page.goto("/app/portfolio?demo=1&tab=positions")
  const draft = page.getByTestId("draft-btn-ETH")
  await expect(draft).toBeVisible()
  await expect(draft).toHaveAttribute("aria-label", "Draft hedge")
  await expect(draft).toHaveAttribute("title", "Draft hedge")
  const row = (await page.getByTestId("group-ETH").getByTestId("hedge-group-row").boundingBox())!
  const box = (await draft.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(row.x + row.width)
  expect(box.width).toBe(32)
})

test.describe("390px viewport (demo)", () => {
  test.use({ viewport: { width: 390, height: 800 } })

  test("hedge groups are cards and the page does not scroll sideways", async ({ page }) => {
    await page.goto("/app/portfolio?demo=1&tab=positions")
    await expect(page.getByTestId("hedge-group-card").first()).toBeVisible()
    await expect(page.getByTestId("hedge-group-row")).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})
