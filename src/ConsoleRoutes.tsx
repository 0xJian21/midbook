import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react"
import { Navigate, Route, Routes } from "react-router"
import { getWallet, subscribeWallet } from "./lib/wallet"
import { ChatPage } from "./Chat"
import { Console } from "./Console"
import { ConsoleLayout } from "./ConsoleLayout"
import { PluginsPage } from "./Plugins"
import { SettingsPage } from "./Settings"
import { StrategiesPage } from "./Strategies"

const PrivyBridge = lazy(() => import("./PrivyBridge"))

// Privy loads only when the server has a PRIVY_APP_ID; otherwise sign-in stays the browser wallet.
function PrivyLoader() {
  const [appId, setAppId] = useState<string | null>(null)
  useEffect(() => {
    fetch("/api/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { privyAppId?: unknown } | null) => typeof c?.privyAppId === "string" && setAppId(c.privyAppId))
      .catch(() => undefined)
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
        <Route path="plugins" element={<PluginsPage />} />
        <Route path="strategies" element={<StrategiesPage />} />
        {/* The hedge calculator now lives in the chat (ask to hedge with a prediction market). */}
        <Route path="prediction" element={<Navigate to="/app" replace />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
    </>
  )
}

// The portfolio cluster is kept per wallet: a sign-in or sign-out reloads it.
function PortfolioPage() {
  const wallet = useSyncExternalStore(subscribeWallet, getWallet)
  return <Console key={wallet?.address ?? "demo"} />
}
