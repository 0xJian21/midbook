import { expect, test, type Page } from "@playwright/test"
import { mockInfo } from "./fixtures/mock-info"
import { defaults, ONE, perUser, TWO } from "./fixtures/watchlist"

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64")
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

// Everything is mocked: no request reaches an Ethereum RPC or an avatar host.
async function mockEns(page: Page, byAddress: Record<string, { name: string; avatar: string | null } | null>, agent?: { name: string; avatar: string | null }) {
  await page.route("**/api/ens*", (route) => {
    const q = new URL(route.request().url()).searchParams
    const hit = q.get("agent") === "1" ? agent : byAddress[(q.get("address") ?? "").toLowerCase()]
    const body = hit ? { ok: true, ...hit } : q.get("agent") === "1" || hit === null ? { ok: true, name: null, avatar: null } : { ok: false }
    return route.fulfill({ status: body.ok ? 200 : 502, contentType: "application/json", body: JSON.stringify(body) })
  })
  await page.route("https://img.example/**", (route) => route.fulfill({ status: 200, contentType: "image/png", body: PNG }))
}

async function add(page: Page, address: string) {
  await page.getByLabel("Wallet address").fill(address)
  await page.getByRole("button", { name: "Add" }).click()
}

test("a watchlist row shows the ENS name and avatar; an address with no name keeps the short address", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await mockEns(page, { [ONE]: { name: "alice.eth", avatar: "https://img.example/alice.png" }, [TWO]: null })
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await add(page, TWO)
  const rows = page.getByTestId("address-row")
  await expect(rows.nth(0)).toHaveText("alice.eth")
  await expect(rows.nth(0)).toHaveAttribute("title", ONE)
  await expect(page.getByTestId("ens-avatar")).toHaveCount(1)
  await expect(rows.nth(1)).toHaveText(short(TWO))
  await expect(rows.nth(1)).toHaveAttribute("title", TWO)
  await expect(page.getByRole("checkbox", { name: `Include ${ONE}` })).toBeVisible()
})

test("a failed avatar image is dropped and the name stays", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await mockEns(page, { [ONE]: { name: "alice.eth", avatar: "https://img.example/alice.png" } })
  await page.route("https://img.example/**", (route) => route.abort())
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await expect(page.getByTestId("address-row")).toHaveText("alice.eth")
  await expect(page.getByTestId("ens-avatar")).toHaveCount(0)
})

test("a failed ENS lookup shows the short address", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await mockEns(page, {})
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await expect(page.getByTestId("address-row")).toHaveText(short(ONE))
  await expect(page.getByTestId("ens-avatar")).toHaveCount(0)
})

test("the agent ENS shows in the header only when it resolves", async ({ page }) => {
  await mockEns(page, {}, { name: "midbook.eth", avatar: null })
  await page.goto("/app/portfolio")
  await expect(page.getByTestId("agent-ens")).toHaveText("Midbook · midbook.eth")
})

test("no agent ENS and the demo view invent nothing", async ({ page }) => {
  await mockEns(page, {})
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("data-source-badge")).toHaveText("Demo data")
  await expect(page.getByTestId("agent-ens")).toHaveCount(0)
  await expect(page.getByTestId("address-row")).toHaveCount(0)
})
