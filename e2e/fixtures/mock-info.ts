import type { Page } from "@playwright/test"

const INFO = "https://api.hyperliquid.xyz/info"

// Mocks the info API by request type and counts calls. Nothing reaches the live API.
export async function mockInfo(page: Page, responses: Record<string, unknown> | "fail") {
  const calls: string[] = []
  await page.route(INFO, (route) => {
    const type = route.request().postDataJSON().type as string
    calls.push(type)
    if (responses === "fail") return route.fulfill({ status: 500, body: "boom" })
    return route.fulfill({ json: responses[type] })
  })
  return calls
}
