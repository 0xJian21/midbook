// Sent on every response: static files and /api, by `pnpm start` (server/prod-server.ts) and, for static files, by
// the Vercel routes (scripts/vercel-build.mjs). The enforced CSP has only directives that load nothing.
// SA-16 (docs/SECURITY_AUDIT.md): script/connect/style allowlists ship as Report-Only first. The browser logs what
// they would block and blocks nothing; enforce only once they show zero violations on the live URL.
const REPORT_ONLY_CSP: Record<string, string[]> = {
  // Privy's captcha (Cloudflare Turnstile).
  "script-src": ["'self'", "https://challenges.cloudflare.com"],
  "connect-src": [
    "'self'",
    // Read straight from the browser: the Hyperliquid info API and Polymarket positions (src/lib/).
    "https://api.hyperliquid.xyz",
    "https://data-api.polymarket.com",
    // Privy: auth API and the RPCs of its embedded wallets (one subdomain per chain).
    "https://auth.privy.io",
    "https://*.rpc.privy.systems",
    // WalletConnect/Reown, used by Privy's wallet login: relay, RPC, telemetry, wallet list.
    "wss://relay.walletconnect.com",
    "wss://relay.walletconnect.org",
    "https://rpc.walletconnect.com",
    "https://rpc.walletconnect.org",
    "https://pulse.walletconnect.org",
    "https://api.web3modal.org",
    "https://explorer-api.walletconnect.com",
  ],
  // The inline boot style in index.html, and the <style> tags Privy and Sonner inject at runtime.
  "style-src": ["'self'", "'unsafe-inline'"],
}

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  "Content-Security-Policy-Report-Only": Object.entries(REPORT_ONLY_CSP)
    .map(([directive, sources]) => `${directive} ${sources.join(" ")}`)
    .join("; "),
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}
