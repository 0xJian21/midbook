import { lazy, Suspense } from "react"
import Landing from "./Landing"
import { AppSkeleton } from "./AppSkeleton"
import { loadConsole } from "./loadConsole"
import { NotFound } from "./NotFound"
import { isClientRoute } from "./lib/clientRoutes"
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router"

// The console (charts, viem, the info client) loads only on /app, so the landing stays light.
const ConsoleRoutes = lazy(loadConsole)
const Intro = lazy(() => import("./Intro"))

// Apart from the router, so that the build can render the landing without a browser (src/prerender.tsx).
export function AppRoutes() {
  const { pathname } = useLocation()
  if (!isClientRoute(pathname)) return <NotFound />
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route
        path="/intro"
        element={
          <Suspense fallback={null}>
            <Intro />
          </Suspense>
        }
      />
      {/* The old /slides deck is now the landing itself. */}
      <Route path="/slides" element={<Navigate to="/" replace />} />
      <Route
        path="/app/*"
        element={
          <Suspense fallback={<AppSkeleton />}>
            <ConsoleRoutes />
          </Suspense>
        }
      />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
