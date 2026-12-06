import type { Page } from "@playwright/test"

const INFO = "https://api.hyperliquid.xyz/info"

type ByType = Record<string, unknown>

// Harmless defaults for the history types, so specs that do not care about history keep working.
// A response of "fail" for a type (global or per user) makes just that type return HTTP 500.
const DEFAULTS: ByType = { userFunding: [], userFills: [], spotMeta: { tokens: [], universe: [] } }

// Mocks the info API by request type and counts calls. Nothing reaches the live API.
// Types served per request type: userFunding, userFills and spotMeta default to empty responses.
// `perUser` (keys are lower-case addresses) overrides the per-user types (clearinghouseState,
// spotClearinghouseState) for that address, or makes every call for that address fail with "fail".
export async function mockInfo(
  page: Page,
  responses: ByType | "fail",
  perUser: Record<string, ByType | "fail"> = {},
) {
  const calls: string[] = []
  // The portfolio also reads Polymarket positions per address: none here, and nothing reaches Polymarket.
  await page.route("https://data-api.polymarket.com/**", (route) => route.fulfill({ json: { data: [] } }))
  await page.route(INFO, (route) => {
    const body = route.request().postDataJSON() as { type: string; user?: string; startTime?: number; endTime?: number }
    calls.push(body.type)
    if (responses === "fail") return route.fulfill({ status: 500, body: "boom" })
    const own = body.user ? perUser[body.user.toLowerCase()] : undefined
    if (own === "fail") return route.fulfill({ status: 500, body: "boom" })
    // userFillsByTime is served from its own response when a fixture has one, else from userFills.
    const hasByTime = (own && "userFillsByTime" in own) || "userFillsByTime" in responses
    const type = body.type === "userFillsByTime" && !hasByTime ? "userFills" : body.type
    const json = own && type in own ? own[type] : (responses[type] ?? DEFAULTS[type])
    if (json === "fail") return route.fulfill({ status: 500, body: "boom" })
    // Like Hyperliquid, userFunding and userFillsByTime return the EARLIEST rows of [startTime, endTime]:
    // 500 funding rows, 2000 fills.
    if ((body.type === "userFunding" || body.type === "userFillsByTime") && Array.isArray(json)) {
      const { startTime = 0, endTime = Infinity } = body
      const rows = (json as { time: number }[]).filter((r) => r.time >= startTime && r.time <= endTime).sort((a, b) => a.time - b.time)
      return route.fulfill({ json: rows.slice(0, body.type === "userFunding" ? 500 : 2000) })
    }
    return route.fulfill({ json })
  })
  return calls
}
