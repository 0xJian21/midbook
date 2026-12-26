// The Build Output API v3 config.json written by scripts/vercel-build.mjs. Vercel serves the static files itself, so
// the security headers that `pnpm start` sends (server/security-headers.ts) are added here for every path. The rest matches
// server/static.ts: client routes get the shell, unknown paths get it with status 404. Vercel ignores case in `src`.
import { CLIENT_ROUTE_PATTERN } from "../src/lib/clientRoutes.ts"
import { SECURITY_HEADERS } from "../server/security-headers.ts"

export const VERCEL_CONFIG = {
  version: 3,
  routes: [
    { src: "^/(.*)$", headers: SECURITY_HEADERS, continue: true },
    { src: "^/api(/.*)?$", dest: "/api" },
    { src: "^/(?:index|shell)\\.html$", dest: "/shell.html", status: 404 },
    { handle: "filesystem" },
    { src: CLIENT_ROUTE_PATTERN, dest: "/shell.html" },
    { src: "^/(.*)$", dest: "/shell.html", status: 404 },
  ],
}
