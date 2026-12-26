import { Link } from "react-router"
import Logo from "./Logo"

// Any path that is not in CLIENT_ROUTES. The server sends it with status 404.
export function NotFound() {
  const link = "rounded-full px-5 py-2.5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
  return (
    <main className="dark flex min-h-svh flex-col items-center justify-center gap-6 bg-background px-6 text-center font-brand text-foreground" data-testid="not-found">
      <Logo />
      <h1 className="text-4xl font-semibold tracking-tight">Page not found</h1>
      <p className="text-muted-foreground">There is nothing at this address.</p>
      <nav aria-label="Not found" className="flex flex-wrap justify-center gap-3">
        <Link to="/app" className={`${link} bg-accent text-accent-foreground`}>
          Try Midbook
        </Link>
        <Link to="/" className={`${link} border border-border`}>
          Home
        </Link>
      </nav>
    </main>
  )
}
