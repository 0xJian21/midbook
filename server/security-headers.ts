// Sent on every response: static files and /api, by `pnpm start` (server/prod-server.ts) and, for static files, by
// the Vercel routes (scripts/vercel-build.mjs). No script/style/connect CSP yet: Privy, WalletConnect and the
// Hyperliquid endpoints need a tested allowlist first (docs/SECURITY_AUDIT.md). These directives load nothing.
export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}
