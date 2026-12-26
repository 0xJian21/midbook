import { readFile, realpath, stat } from "node:fs/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import path from "node:path"
import { canonicalClientRoute, isClientRoute } from "../src/lib/clientRoutes.ts"

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
}

function reply(res: ServerResponse, status: number, type: string, body: string | Buffer, extra: Record<string, string> = {}, head = false) {
  res.writeHead(status, { "Content-Type": type, "Content-Length": Buffer.byteLength(body), ...extra })
  res.end(head ? undefined : body)
}

const text = (res: ServerResponse, status: number, message: string, extra?: Record<string, string>) =>
  reply(res, status, "text/plain; charset=utf-8", message, extra)

// Serves a built dist/. Only GET and HEAD. "/" is the prerendered landing (index.html); every other client route is the
// empty shell (shell.html). An unknown path is a 404: plain text when it has an extension, otherwise the shell, where
// the client shows its not-found page. An odd spelling of a client route ("/app//") is a 308 to the usual one. The two HTML files are not pages of their own.
export function createStaticHandler(distDir: string) {
  const root = path.resolve(distDir)
  // Resolved on first use, not at creation: an eager promise nobody awaits becomes an unhandled rejection if dist is gone.
  let realRoot: Promise<string> | undefined

  return async function handleStatic(req: IncomingMessage, res: ServerResponse) {
    if (req.method !== "GET" && req.method !== "HEAD") return text(res, 405, "Method not allowed", { Allow: "GET, HEAD" })
    const head = req.method === "HEAD"

    const [, rawPath, query] = /^([^?#]*)(\??[^#]*)/.exec(req.url ?? "")!
    let decoded: string
    try {
      decoded = decodeURIComponent(rawPath)
    } catch {
      return text(res, 400, "Bad request")
    }
    if (!decoded.startsWith("/") || decoded.includes("\0") || decoded.includes("\\") || decoded.split("/").includes("..")) {
      return text(res, 400, "Bad request")
    }

    if (decoded.split("/").some((seg) => seg.startsWith("."))) return text(res, 404, "Not found")

    let file = path.join(root, decoded)
    if (file !== root && !file.startsWith(root + path.sep)) return text(res, 400, "Bad request")

    let info = await stat(file).catch(() => null)
    if (info?.isDirectory()) {
      file = path.join(file, "index.html")
      info = await stat(file).catch(() => null)
    }
    let status = 200
    if (!info?.isFile() || (decoded !== "/" && file.endsWith(".html"))) {
      if (!isClientRoute(rawPath)) {
        const canonical = canonicalClientRoute(rawPath)
        if (canonical) return text(res, 308, "Permanent redirect", { Location: canonical + query, "Cache-Control": "no-cache" })
        const ext = path.extname(decoded)
        if (ext && ext !== ".html") return text(res, 404, "Not found")
        status = 404
      }
      file = path.join(root, "shell.html")
    }

    // A symlink inside dist must not lead outside it.
    const real = await realpath(file)
    const rr = await (realRoot ??= realpath(root))
    if (real !== rr && !real.startsWith(rr + path.sep)) return text(res, 404, "Not found")

    const ext = path.extname(file).toLowerCase()
    const cache = decoded.startsWith("/assets/") && status === 200
      ? "public, max-age=31536000, immutable"
      : "no-cache"
    reply(res, status, TYPES[ext] ?? "application/octet-stream", await readFile(file), { "Cache-Control": cache }, head)
  }
}
