import { existsSync } from "node:fs"
import path from "node:path"
import { createProdServer } from "./prod-server.ts"

const host = process.env.MIDBOOK_SERVER_HOST?.trim() || "127.0.0.1"
const requested = Number(process.env.MIDBOOK_SERVER_PORT?.trim() || NaN)
const listenPort = Number.isInteger(requested) && requested >= 1 && requested <= 65535 ? requested : 3000
const distDir = path.resolve(process.env.MIDBOOK_DIST_DIR?.trim() || "dist")

for (const file of ["index.html", "shell.html"].map((f) => path.join(distDir, f))) {
  if (existsSync(file)) continue
  console.error(`Missing ${file}. Run "pnpm build" first.`)
  process.exit(1)
}

const server = createProdServer({ distDir, env: process.env })
server.listen(listenPort, host, () => console.log(`Midbook server listening on ${host}:${listenPort}`))

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    server.close(() => process.exit(0))
    server.closeAllConnections()
  })
}
