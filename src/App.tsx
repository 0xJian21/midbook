import { PanelLeft } from "lucide-react"
import { BrowserRouter, Link, Route, Routes } from "react-router"

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app" element={<Console />} />
      </Routes>
    </BrowserRouter>
  )
}

function Landing() {
  return (
    <main className="mx-auto flex min-h-svh max-w-lg flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-medium">Midbook</h1>
      <p>An agent for your whole on-chain portfolio</p>
      <Link to="/app" className="w-fit underline">
        Open console
      </Link>
    </main>
  )
}

function Console() {
  return (
    <div className="flex min-h-svh">
      <aside className="flex w-56 items-center gap-2 border-r p-4">
        <PanelLeft aria-hidden="true" className="size-4" />
        <span>Sidebar</span>
      </aside>
      <main className="flex-1 p-6">
        <p>Read-only portfolio: coming in M1</p>
      </main>
    </div>
  )
}
