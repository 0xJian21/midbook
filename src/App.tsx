import { lazy, Suspense } from "react"
import Landing from "./Landing"
import { AppSkeleton } from "./AppSkeleton"
import { loadConsole } from "./loadConsole"
import { BrowserRouter, Navigate, Route, Routes } from "react-router"

// The console (charts, viem, the info client) loads only on /app, so the landing stays light.
const ConsoleRoutes = lazy(loadConsole)

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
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
    </BrowserRouter>
  )
}
