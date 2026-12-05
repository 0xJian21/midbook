import { lazy, Suspense } from "react"
import Landing from "./Landing"
import { BrowserRouter, Route, Routes } from "react-router"

// The console (charts, viem, the info client) loads only on /app, so the landing stays light.
const ConsoleRoutes = lazy(() => import("./ConsoleRoutes"))

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route
          path="/app/*"
          element={
            <Suspense fallback={null}>
              <ConsoleRoutes />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
