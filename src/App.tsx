import { ChatPage } from "./Chat"
import { Console } from "./Console"
import { ConsoleLayout } from "./ConsoleLayout"
import Landing from "./Landing"
import { PluginsPage } from "@/Plugins"
import { SettingsPage } from "./Settings"
import Slides from "./Slides"
import { StrategiesPage } from "./Strategies"
import { BrowserRouter, Route, Routes } from "react-router"

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app" element={<ConsoleLayout />}>
          <Route index element={<ChatPage />} />
          <Route path="c/:id" element={<ChatPage />} />
          <Route path="portfolio" element={<Console />} />
          <Route path="plugins" element={<PluginsPage />} />
          <Route path="strategies" element={<StrategiesPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="/slides" element={<Slides />} />
      </Routes>
    </BrowserRouter>
  )
}
