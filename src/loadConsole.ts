// The console bundle, shared so the landing can fetch it before a visitor opens /app.
export const loadConsole = () => import("./ConsoleRoutes")

// Fetches it ahead of a visit. A failed fetch is not lost: opening /app asks again.
export const warmConsole = () => void loadConsole().catch(() => {})

// Downloads the console without running it: running it blocks a slow phone for about 90 ms. The build lists the scripts
// in the landing page (scripts/prerender.mjs); the dev server has no list, so there it is imported.
function downloadConsole() {
  const scripts = document.querySelector<HTMLMetaElement>("meta[name=console-scripts]")?.content.split(" ")
  if (!scripts) return warmConsole()
  for (const href of scripts) document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", href }))
}

// Not in TypeScript's DOM types, and missing in Safari and Firefox.
type Connection = { saveData?: boolean; effectiveType?: string }

// Downloads the console once the page has loaded and the browser is idle, so the first tap on a phone does not wait for
// it. Not when the visitor saves data or is on 2G: there it still loads when they reach for a link.
export function loadConsoleWhenIdle(): () => void {
  const { connection } = navigator as Navigator & { connection?: Connection }
  if (connection?.saveData || connection?.effectiveType?.endsWith("2g")) return () => {}
  let cancelled = false
  const load = () => !cancelled && downloadConsole()
  // Safari has no requestIdleCallback.
  const whenIdle = () => ("requestIdleCallback" in window ? requestIdleCallback(load) : setTimeout(load, 1000))
  if (document.readyState === "complete") whenIdle()
  else window.addEventListener("load", whenIdle, { once: true })
  return () => {
    cancelled = true
    window.removeEventListener("load", whenIdle)
  }
}
