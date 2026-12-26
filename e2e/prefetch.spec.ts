import { expect, test, type Page } from "@playwright/test"

// When the landing fetches the console bundle: on its own once the page has loaded and is idle, sooner when a visitor
// reaches for a link to /app, and only then for a visitor who saves data or is on a very slow network.
test.beforeEach(async ({ page, baseURL }) => {
  await page.route((url) => url.origin !== baseURL, (route) => route.abort())
  await page.route("**/api/**", (route) => route.fulfill({ status: 503, json: { ok: false } }))
})

function consoleRequests(page: Page) {
  const urls: string[] = []
  page.on("request", (r) => {
    if (r.url().includes("/ConsoleRoutes")) urls.push(r.url())
  })
  return urls
}

const setConnection = (page: Page, connection: { saveData?: boolean; effectiveType?: string } | undefined) =>
  page.addInitScript((value) => Object.defineProperty(navigator, "connection", { value, configurable: true }), connection)

// Gives the page time to do what it should not do: idle callbacks run, and the Safari timer is well past.
const settle = (page: Page) => page.waitForTimeout(2000)

for (const [name, connection] of [
  ["on 4G", { saveData: false, effectiveType: "4g" }],
  ["on 3G", { saveData: false, effectiveType: "3g" }],
  ["in a browser that does not report its network", undefined],
] as const) {
  test(`the idle landing fetches the console ${name}`, async ({ page }) => {
    await setConnection(page, connection)
    const requests = consoleRequests(page)
    await page.goto("/")
    await expect.poll(() => requests.length).toBe(1)
    await expect(page).toHaveURL("/")
  })
}

test("the idle landing fetches the console in a browser without requestIdleCallback", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, "requestIdleCallback"))
  const requests = consoleRequests(page)
  await page.goto("/")
  await expect.poll(() => requests.length).toBe(1)
})

test("the console waits until the page has loaded", async ({ page }) => {
  // One picture that never finishes keeps the load event away.
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.addInitScript(() =>
    document.addEventListener("DOMContentLoaded", () => {
      const img = new Image()
      img.src = "/held.png"
      document.body.append(img)
    }),
  )
  await page.route("**/held.png", async (route) => {
    await held
    await route.fulfill({ status: 404 })
  })
  const requests = consoleRequests(page)
  await page.goto("/", { waitUntil: "domcontentloaded" })
  await expect(page.getByTestId("cta-app")).toBeVisible()
  await settle(page)
  expect(requests).toEqual([])
  release()
  await expect.poll(() => requests.length).toBe(1)
})

for (const [name, connection] of [
  ["saves data", { saveData: true, effectiveType: "4g" }],
  ["is on 2G", { saveData: false, effectiveType: "2g" }],
  ["is on slow 2G", { saveData: false, effectiveType: "slow-2g" }],
] as const) {
  test(`a visitor who ${name} fetches the console only on reaching for a link to it`, async ({ page }) => {
    await setConnection(page, connection)
    const requests = consoleRequests(page)
    await page.goto("/")
    await expect(page.getByTestId("cta-app")).toBeVisible()
    await settle(page)
    expect(requests).toEqual([])
    await page.getByTestId("cta-app").hover()
    await expect.poll(() => requests.length).toBe(1)
    await page.getByTestId("cta-app").click()
    await expect(page.getByTestId("lock-line")).toBeVisible()
  })
}

for (const [name, connection] of [
  ["idle", { saveData: false, effectiveType: "4g" }],
  ["on-reach", { saveData: true, effectiveType: "4g" }],
] as const) {
  test(`a failed ${name} fetch raises no error, and the link still opens the console`, async ({ page }) => {
    await setConnection(page, connection)
    const errors: string[] = []
    page.on("pageerror", (e) => errors.push(String(e)))
    let failed = 0
    await page.route("**/ConsoleRoutes*", (route) => (failed++ ? route.fallback() : route.abort()))
    await page.goto("/")
    if (name === "on-reach") await page.getByTestId("cta-app").hover()
    await expect.poll(() => failed).toBe(1)
    await page.getByTestId("cta-app").click()
    await expect(page.getByTestId("lock-line")).toBeVisible()
    expect(errors).toEqual([])
  })
}
