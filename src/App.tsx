import { Console } from "./Console"
import Landing from "./Landing"
import { PluginsPage } from "./Plugins"
import Slides from "./Slides"
import { BrowserRouter, Route, Routes } from "react-router"

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app" element={<Console />} />
        <Route path="/slides" element={<Slides />} />
        {/* Temporary: the chat console renders PluginsPage inside its sidebar layout. Drop this route in the merge. */}
        <Route
          path="/app/plugins"
          element={
            <div className="dark min-h-svh bg-background text-foreground">
              <PluginsPage />
            </div>
          }
        />
      </Routes>
    </BrowserRouter>
  )
}
