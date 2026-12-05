import { Route, Routes } from "react-router"
import { ChatPage } from "./Chat"
import { Console } from "./Console"
import { ConsoleLayout } from "./ConsoleLayout"
import { PluginsPage } from "./Plugins"
import { SettingsPage } from "./Settings"
import { PredictionPage, StrategiesPage } from "./Strategies"

// Every /app route, split out of App.tsx so the landing does not load the console bundle.
export default function ConsoleRoutes() {
  return (
    <Routes>
      <Route element={<ConsoleLayout />}>
        <Route index element={<ChatPage />} />
        <Route path="c/:id" element={<ChatPage />} />
        <Route path="portfolio" element={<Console />} />
        <Route path="plugins" element={<PluginsPage />} />
        <Route path="strategies" element={<StrategiesPage />} />
        <Route path="prediction" element={<PredictionPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  )
}
