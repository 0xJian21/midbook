import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')!
const app = (
  <StrictMode>
    <App />
  </StrictMode>
)
// The build puts the landing's HTML in the page for "/" (scripts/prerender.mjs); every other page starts empty.
if ('prerendered' in root.dataset) hydrateRoot(root, app)
else createRoot(root).render(app)
