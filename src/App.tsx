import { Console } from "./Console"
import Landing from "./Landing"
import Slides from "./Slides"
import { BrowserRouter, Route, Routes } from "react-router"

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app" element={<Console />} />
        <Route path="/slides" element={<Slides />} />
      </Routes>
    </BrowserRouter>
  )
}
