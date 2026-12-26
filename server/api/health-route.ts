// GET /api/health: liveness and the running commit. It checks no upstream and returns nothing else from the env.
import { execFileSync } from "node:child_process"
import type { IncomingMessage, ServerResponse } from "node:http"

// The commit this server was started from, so the live URL can be checked against the branch. Public, not a secret.
// On Vercel there is no git checkout: the build sets MIDBOOK_BUILD_COMMIT.
const BUILD_COMMIT = (() => {
  if (process.env.MIDBOOK_BUILD_COMMIT) return process.env.MIDBOOK_BUILD_COMMIT
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim()
  } catch {
    return "unknown"
  }
})()

export function handleHealthHttp(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader("content-type", "application/json")
  res.setHeader("cache-control", "no-store")
  res.end(JSON.stringify({ ok: true, commit: BUILD_COMMIT }))
}
