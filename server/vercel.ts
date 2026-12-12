// Vercel function: every /api/* request, through the same handler as `pnpm start` (server/prod-server.ts).
// Static files are served by Vercel itself (scripts/vercel-build.mjs). Env comes from the Vercel project.
// VERCEL=1 is set here too, not left to Vercel's system env, so execute stays off on Vercel (SA-11).
import { createProdHandler } from "./prod-server.ts"

export default createProdHandler({ distDir: "", env: { ...process.env, VERCEL: "1" } })
