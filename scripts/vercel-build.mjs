// Builds .vercel/output (Vercel Build Output API v3) for `vercel deploy --prebuilt`:
// dist/ as static files, server/vercel.ts bundled as one Node function at /api, and an SPA fallback.
// Run after `pnpm build`: node scripts/vercel-build.mjs
import { execFileSync } from "node:child_process"
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { build } from "esbuild"

const out = ".vercel/output"
const fn = `${out}/functions/api.func`
const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim()

rmSync(out, { recursive: true, force: true })
cpSync("dist", `${out}/static`, { recursive: true })
mkdirSync(fn, { recursive: true })
await build({
  entryPoints: ["server/vercel.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  outfile: `${fn}/index.mjs`,
  define: { "process.env.MIDBOOK_BUILD_COMMIT": JSON.stringify(commit) },
  // CommonJS dependencies inside an ESM bundle need require.
  banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
  logLevel: "warning",
})
writeFileSync(`${fn}/.vc-config.json`, JSON.stringify({ runtime: "nodejs22.x", handler: "index.mjs", launcherType: "Nodejs", maxDuration: 60, shouldAddHelpers: false }))
writeFileSync(
  `${out}/config.json`,
  JSON.stringify({
    version: 3,
    routes: [
      { src: "^/api(/.*)?$", dest: "/api" },
      { handle: "filesystem" },
      { src: "^/(.*)$", dest: "/index.html" },
    ],
  }),
)
console.log(`built ${out} at ${commit}`)
