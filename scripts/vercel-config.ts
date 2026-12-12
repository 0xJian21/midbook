// The Build Output API v3 config.json written by scripts/vercel-build.mjs. Vercel serves the static files itself, so
// the security headers that `pnpm start` sends (server/security-headers.ts) are added here for every path.
import { SECURITY_HEADERS } from "../server/security-headers.ts"

export const VERCEL_CONFIG = {
  version: 3,
  routes: [
    { src: "^/(.*)$", headers: SECURITY_HEADERS, continue: true },
    { src: "^/api(/.*)?$", dest: "/api" },
    { handle: "filesystem" },
    { src: "^/(.*)$", dest: "/index.html" },
  ],
}
