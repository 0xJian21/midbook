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

test("a watchlist row shows the ENS name and avatar; an address with no name gets a wallet number, never the address", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await mockEns(page, { [ONE]: { name: "alice.eth", avatar: "https://img.example/alice.png" }, [TWO]: null })
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await add(page, TWO)
  const rows = page.getByTestId("address-row")
  await expect(rows.nth(0)).toHaveText("alice.eth")
  await expect(page.getByTestId("ens-avatar")).toHaveCount(1)
  await expect(rows.nth(1)).toHaveText("Wallet 2")
  await expect(page.getByRole("checkbox", { name: "Include alice.eth" })).toBeVisible()
  await expect(page.locator("main")).not.toContainText(short(TWO))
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

test("a failed ENS lookup shows a wallet number", async ({ page }) => {
  await mockInfo(page, defaults, perUser)
  await mockEns(page, {})
  await page.goto("/app/portfolio")
  await add(page, ONE)
  await expect(page.getByTestId("address-row")).toHaveText("Wallet 1")
  await expect(page.getByTestId("ens-avatar")).toHaveCount(0)
})

test("the agent ENS shows in the header only when it resolves", async ({ page }) => {
  await mockEns(page, {}, { name: "midbook.eth", avatar: null })
  await page.goto("/app/portfolio")
  await expect(page.getByTestId("agent-ens")).toHaveText("Midbook · midbook.eth")
})

test("the agent's Sepolia subname shows in the sidebar with its text records and in Settings", async ({ page }) => {
  await page.route("**/api/ens*", (route) => {
    const q = new URL(route.request().url()).searchParams
    if (q.get("agent") !== "1") return route.fulfill({ json: { ok: true, name: null, avatar: null } })
    return route.fulfill({
      json: {
        ok: true,
        name: "agent.midbook.eth",
        avatar: null,
        network: "sepolia",
        records: { description: "Watches and hedges basis trades.", "hedera-topic": "0.0.123", permissions: "Always ask", evil: "x" },
      },
    })
  })
  await page.goto("/app")
  const chip = page.getByTestId("agent-chip").first()
  await expect(chip).toContainText("agent.midbook.eth")
  await expect(chip).toContainText("Sepolia")
  await chip.click()
  const card = page.getByTestId("agent-card")
  await expect(card.getByTestId("agent-record-hedera-topic")).toHaveText("0.0.123")
  await expect(card.getByTestId("agent-record-permissions")).toHaveText("Always ask")
  await expect(card).not.toContainText("evil")
  await expect(card.getByRole("link", { name: /Open in the ENS app/ })).toHaveAttribute("href", "https://sepolia.app.ens.domains/agent.midbook.eth")
  await page.keyboard.press("Escape")
  await page.goto("/app/settings?s=account")
  await expect(page.getByTestId("settings-ens")).toHaveText("Midbook · agent.midbook.eth · ENS on Sepolia testnet")
  await expect(page.getByTestId("settings-ens-records")).toContainText("Watches and hedges basis trades.")
})

test("no agent ENS and the demo view invent nothing", async ({ page }) => {
  await mockEns(page, {})
  await page.goto("/app/portfolio?demo=1")
  await expect(page.getByTestId("data-source-badge")).toHaveText("Demo data")
  await expect(page.getByTestId("agent-ens")).toHaveCount(0)
  await expect(page.getByTestId("agent-chip")).toHaveCount(0)
  await expect(page.getByTestId("address-row")).toHaveCount(0)
})
