// The Build Output API v3 config.json written by scripts/vercel-build.mjs. Vercel serves the static files itself, so
// the security headers that `pnpm start` sends (server/security-headers.ts) are added here for every path. The rest matches
// server/static.ts: client routes get the shell, unknown paths get it with status 404. Vercel ignores case in `src`.
import { CLIENT_ROUTE_PATTERN, CLIENT_ROUTES } from "../src/lib/clientRoutes.ts"
import { SECURITY_HEADERS } from "../server/security-headers.ts"

// A client route with repeated slashes ("/app//") goes to its usual spelling, as in server/static.ts. Each Location is a
// literal path that starts with one "/", plus at most one captured id without a slash, so none can leave the site.
// Not covered: percent-encoded letters ("/%61pp"), which a pattern cannot decode. They stay a 404 here.
const SLASH_REDIRECTS = CLIENT_ROUTES.map((route) => ({
  src: `^${route.split("/").filter(Boolean).map((s) => `/+${s.replace(/:\w+/, "([\\w.~%-]+)")}`).join("")}/*$`,
  headers: { Location: route.replace(/:\w+/, "$1") },
  status: 308,
}))

export const VERCEL_CONFIG = {
  version: 3,
  routes: [
    { src: "^/(.*)$", headers: SECURITY_HEADERS, continue: true },
    { src: "^/api(/.*)?$", dest: "/api" },
    { src: "^/(?:index|shell)\\.html$", dest: "/shell.html", status: 404 },
    { handle: "filesystem" },
    { src: CLIENT_ROUTE_PATTERN, dest: "/shell.html" },
    ...SLASH_REDIRECTS,
    { src: "^/(.*)$", dest: "/shell.html", status: 404 },
  ],
}
