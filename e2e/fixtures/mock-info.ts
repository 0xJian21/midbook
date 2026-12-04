import type { Page } from "@playwright/test"

const INFO = "https://api.hyperliquid.xyz/info"

type ByType = Record<string, unknown>

// Mocks the info API by request type and counts calls. Nothing reaches the live API.
// `perUser` (keys are lower-case addresses) overrides the per-user types (clearinghouseState,
// spotClearinghouseState) for that address, or makes every call for that address fail with "fail".
export async function mockInfo(
  page: Page,
  responses: ByType | "fail",
  perUser: Record<string, ByType | "fail"> = {},
) {
  const calls: string[] = []
  await page.route(INFO, (route) => {
    const body = route.request().postDataJSON() as { type: string; user?: string }
    calls.push(body.type)
    if (responses === "fail") return route.fulfill({ status: 500, body: "boom" })
    const own = body.user ? perUser[body.user.toLowerCase()] : undefined
    if (own === "fail") return route.fulfill({ status: 500, body: "boom" })
    return route.fulfill({ json: own && body.type in own ? own[body.type] : responses[body.type] })
  })
  return calls
}
