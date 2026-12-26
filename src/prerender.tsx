import { StrictMode } from "react"
import { renderToString } from "react-dom/server"
import { StaticRouter } from "react-router"
import { AppRoutes } from "./App"

// The landing as HTML, for scripts/prerender.mjs. The tree matches main.tsx, which hydrates it.
export const renderLanding = () =>
  renderToString(
    <StrictMode>
      <StaticRouter location="/">
        <AppRoutes />
      </StaticRouter>
    </StrictMode>,
  )
