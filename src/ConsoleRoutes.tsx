import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react"
import { Navigate, Route, Routes, useSearchParams } from "react-router"
import { getWallet, setAuthState, subscribeWallet } from "./lib/wallet"
import { ChatPage } from "./Chat"
import { ConsoleLayout } from "./ConsoleLayout"
import { LpPage } from "./LpPage"
import { SettingsModal } from "./SettingsModal"

// Privy (the largest part of the console) is fetched only once /api/config reports a PRIVY_APP_ID; otherwise sign-in stays the browser wallet.
const PrivyBridge = lazy(() => import("./PrivyBridge"))
// The portfolio page (recharts, the cluster views) loads when its route opens.
const Console = lazy(() => import("./Console").then((m) => ({ default: m.Console })))

function PrivyLoader() {
  const [appId, setAppId] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { privyAppId?: unknown } | null) => {
        if (typeof c?.privyAppId !== "string") return setAuthState("ready")
        setAuthState("loading")
        setAppId(c.privyAppId)
      })
      .catch(() => setAuthState("ready"))
  }, [])
  return appId ? (
    <Suspense fallback={null}>
      <PrivyBridge appId={appId} />
    </Suspense>
  ) : null
}

// Every /app route, split out of App.tsx so the landing does not load the console bundle.
export default function ConsoleRoutes() {
  return (
    <>
    <PrivyLoader />
    <Routes>
      <Route element={<ConsoleLayout />}>
        <Route index element={<ChatPage />} />
        <Route path="c/:id" element={<ChatPage />} />
        <Route path="portfolio" element={<PortfolioPage />} />
        <Route path="lp" element={<LpPage />} />
        {/* Plugins and Strategies are sections of the one Settings modal; the old links still land there. */}
        <Route path="plugins" element={<ToSettings section="plugins" from="c" to="c" />} />
        <Route path="strategies" element={<ToSettings section="strategies" from="s" to="id" />} />
        {/* The hedge calculator now lives in the chat (ask to hedge with a prediction market). */}
        <Route path="prediction" element={<Navigate to="/app" replace />} />
        <Route path="settings" element={<SettingsModal />} />
      </Route>
    </Routes>
    </>
  )
}

// The portfolio cluster is kept per wallet: a sign-in or sign-out reloads it.
function PortfolioPage() {
  const wallet = useSyncExternalStore(subscribeWallet, getWallet)
  return (
    <Suspense fallback={null}>
      <Console key={wallet?.address ?? "demo"} />
    </Suspense>
  )
}

function ToSettings({ section, from, to }: { section: string; from: string; to: string }) {
  const [params] = useSearchParams()
  if (section === "strategies" && params.get("template") === "prediction") {
    return <Navigate to={`/app?ask=${encodeURIComponent("Hedge a BTC perp with a Polymarket market.")}`} replace />
  }
  const next = new URLSearchParams({ s: section })
  const v = params.get(from)
  if (v) next.set(to, v)
  return <Navigate to={`/app/settings?${next}`} replace />
}
