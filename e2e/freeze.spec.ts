import { expect, test, type Page } from "@playwright/test"

// /api/freeze is mocked: nothing here touches the server's freeze file.
type Mock = { status: number; json: unknown }

async function mockFreeze(page: Page, initial: Mock, refuse?: "unfreeze_disabled" | "unauthorized") {
  const posts: unknown[] = []
  const tokens: (string | undefined)[] = []
  let state = initial
  await page.route("**/api/freeze", (route) => {
    if (route.request().method() === "POST") {
      const { frozen } = route.request().postDataJSON() as { frozen: boolean }
      posts.push({ frozen })
      tokens.push(route.request().headers()["x-midbook-freeze-token"])
      if (!frozen && refuse) return route.fulfill({ status: 403, json: { ok: false, error: refuse } })
      state = { status: 200, json: { ok: true, frozen, updatedAt: "2026-01-02T00:00:00.000Z" } }
    }
    return route.fulfill(state)
  })
  return { posts, tokens }
}

test("the freeze card shows the server state and toggles it through POST /api/freeze", async ({ page }) => {
  const { posts, tokens } = await mockFreeze(page, { status: 200, json: { ok: true, frozen: false, updatedAt: null } })
  await page.goto("/app/settings?s=permissions")
  await expect(page.getByTestId("freeze-state")).toHaveText("Not frozen.")
  await expect(page.getByTestId("freeze-token")).toHaveCount(0)
  await page.getByTestId("freeze-toggle").click()
  await expect(page.getByTestId("freeze-state")).toHaveText("Frozen. The server refuses every order.")
  await expect(page.getByTestId("freeze-token")).toHaveAttribute("type", "password")
  await expect(page.getByTestId("freeze-token")).toHaveAttribute("autocomplete", "off")
  await page.getByTestId("freeze-token").fill("op-token")
  await page.getByTestId("freeze-toggle").click()
  await expect(page.getByTestId("freeze-state")).toHaveText("Not frozen.")
  expect(posts).toEqual([{ frozen: true }, { frozen: false }])
  expect(tokens).toEqual([undefined, "op-token"])
})

test("a refused unfreeze keeps the card frozen, clears the field and says why", async ({ page }) => {
  const frozen = { status: 200, json: { ok: true, frozen: true, updatedAt: "2026-01-02T00:00:00.000Z" } }
  for (const [refuse, message] of [
    ["unauthorized", "Wrong admin token."],
    ["unfreeze_disabled", "Unfreeze is disabled on this server. The operator unfreezes on the host."],
  ] as const) {
    await page.unroute("**/api/freeze").catch(() => {})
    await mockFreeze(page, frozen, refuse)
    await page.goto("/app/settings?s=permissions")
    await page.getByTestId("freeze-token").fill("nope")
    await page.getByTestId("freeze-toggle").click()
    await expect(page.getByTestId("freeze-error")).toHaveText(message)
    await expect(page.getByTestId("freeze-state")).toHaveText("Frozen. The server refuses every order.")
    await expect(page.getByTestId("freeze-token")).toHaveValue("")
    await expect(page.getByTestId("freeze-toggle")).toHaveText("Unfreeze")
  }
})

test("a frozen server shows frozen with an Unfreeze button", async ({ page }) => {
  await mockFreeze(page, { status: 200, json: { ok: true, frozen: true, updatedAt: "2026-01-02T00:00:00.000Z" } })
  await page.goto("/app/settings?s=permissions")
  await expect(page.getByTestId("freeze-state")).toHaveText("Frozen. The server refuses every order.")
  await expect(page.getByTestId("freeze-toggle")).toHaveText("Unfreeze")
  await expect(page.getByTestId("freeze-token")).toBeVisible()
})

test("an unreachable or failing server reads as frozen and unknown", async ({ page }) => {
  await page.route("**/api/freeze", (route) => route.abort())
  await page.goto("/app/settings?s=permissions")
  await expect(page.getByTestId("freeze-state")).toHaveText("Unknown: the server could not be reached. Treated as frozen.")
  await page.unroute("**/api/freeze")
  await page.route("**/api/freeze", (route) => route.fulfill({ status: 500, json: { ok: false, error: "freeze_unavailable" } }))
  await page.reload()
  await expect(page.getByTestId("freeze-state")).toHaveText("Unknown: the server could not be reached. Treated as frozen.")
})

test("when the server state is unknown the button freezes, never unfreezes", async ({ page }) => {
  const posts: unknown[] = []
  await page.route("**/api/freeze", (route) => {
    if (route.request().method() === "POST") posts.push(route.request().postDataJSON())
    return route.abort()
  })
  await page.goto("/app/settings?s=permissions")
  await expect(page.getByTestId("freeze-toggle")).toHaveText("Freeze")
  await page.getByTestId("freeze-toggle").click()
  await expect(page.getByTestId("freeze-state")).toHaveText("Unknown: the server could not be reached. Treated as frozen.")
  expect(posts).toEqual([{ frozen: true }])
})
