import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http"
import path from "node:path"
import { handleAuditHttp } from "./api/audit-route.ts"
import { handleChatHttp } from "./api/chat-route.ts"
import { handleTokensHttp } from "./api/tokens-route.ts"
import { handleConfigHttp } from "./api/config-route.ts"
import { execFileSync } from "node:child_process"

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
import { handleConnectorsHttp } from "./api/connectors-route.ts"
import { handleDefiHttp, handleEnsHttp, handleQuoteHttp } from "./api/eth-read-route.ts"
import { handleExecuteHttp, handleExecutePreviewHttp } from "./api/execute-route.ts"
import { handleFreezeHttp } from "./api/freeze-route.ts"
import { handleExplainHttp } from "./api/explain-route.ts"
import { handleNewsArticleHttp, handleNewsFeedHttp } from "./api/news-route.ts"
import { handleTrendingHttp } from "./api/polymarket-route.ts"
import type { HcsClient } from "../src/lib/audit/client.ts"
import type { ExecuteDeps } from "./execute/execute.ts"
import { createFreezeStore, type FreezeStore } from "./execute/freeze.ts"
import { createLedger, type Ledger } from "./execute/ledger.ts"
import { readConfigTopicId, resolveTopicId } from "./hcs/config.ts"
import { createAuditService, type AuditService } from "./hcs/service.ts"
import { demoSigner, demoSignerConfigured } from "./hl/signer.ts"
import { handleMcpHttp, handleX402Http } from "./mcp/http.ts"
import { SECURITY_HEADERS } from "./security-headers.ts"
import { createStaticHandler } from "./static.ts"

type Env = Record<string, string | undefined>

// @hashgraph/sdk is about half of the handler's import time and only an audit post needs it, so it loads on the first post.
function lazyHcsClient(env: Env): HcsClient {
  let sdk: Promise<HcsClient> | undefined
  return {
    submitMessage: async (topicId, message) =>
      (await (sdk ??= import("./hcs/sdk-client.ts").then((m) => m.createSdkClient(env)))).submitMessage(topicId, message),
  }
}

// Any spelling of /api (case, percent-encoding) that is not a mounted route gets a JSON 404, never
// the SPA page. The mounted routes above match exactly, like the dev plugins.
function isApiPath(pathname: string): boolean {
  let p = pathname
  try {
    p = decodeURIComponent(pathname)
  } catch {
    return false
  }
  p = p.toLowerCase()
  return p === "/api" || p.startsWith("/api/")
}

// Production server: dist/ plus the same /api/explain, /api/audit, /api/execute, /api/freeze, /api/quote, /api/ens, /api/polymarket/trending, /api/news/feed, /api/news/article, /api/mcp, /api/x402/summary and /api/connectors
// modules the Vite plugins mount. `env` is read per request for explain and once here for the audit service, like the
// plugins. X-Forwarded-For is used only when MIDBOOK_TRUST_PROXY=1, and then only its rightmost hop
// (see clientIp). /api/execute checks approvals against the same AuditService that /api/audit posts
// through; the testnet signer reads HL_TESTNET_AGENT_KEY from `env` at call time, and without it
// execute answers not_configured. On Vercel (VERCEL=1) execute always answers not_configured: each
// function instance has its own /tmp ledger, so the day cap would be per instance (SA-11). Live
// execution runs on one durable `pnpm start` process.
type ProdOpts = {
  distDir: string
  env: Env
  auditService?: AuditService
  ledger?: Ledger
  freeze?: FreezeStore
  fetch?: typeof globalThis.fetch
  now?: () => Date
}

export function createProdServer(opts: ProdOpts): Server {
  return createServer(createProdHandler(opts))
}

// The request handler alone, for the Vercel function (server/vercel.ts), which serves only /api/*.
export function createProdHandler(opts: ProdOpts): (req: IncomingMessage, res: ServerResponse) => Promise<unknown> {
  const { distDir, env } = opts
  const fetchFn = opts.fetch ?? fetch
  const now = opts.now ?? (() => new Date())
  const offline = env.MIDBOOK_AUDIT_OFFLINE === "1"
  const audit =
    opts.auditService ??
    createAuditService({
      client: lazyHcsClient(env),
      fetch: fetchFn,
      getTopicId: () => (offline ? null : resolveTopicId(env, env.HEDERA_TOPIC_ID ? null : readConfigTopicId())),
      now,
    })
  // MIDBOOK_LEDGER_PATH: where the day cap is kept. The freeze file sits beside it.
  const ledgerPath = env.MIDBOOK_LEDGER_PATH || path.resolve(".midbook", "m7-daily.json")
  const freeze = opts.freeze ?? createFreezeStore(path.join(path.dirname(ledgerPath), "m7-freeze.json"))
  const execute: ExecuteDeps = {
    audit,
    ledger: opts.ledger ?? createLedger(ledgerPath),
    freeze,
    signer: demoSigner(env),
    fetch: fetchFn,
    now: () => now().getTime(),
  }
  const executionConfigured = () => env.VERCEL !== "1" && demoSignerConfigured(env)
  const executeOpts = { offline, env, now: () => now().getTime(), configured: executionConfigured }
  const ethReadOpts = { env, fetch: fetchFn, offline, now: () => now().getTime() }
  const serveStatic = createStaticHandler(distDir)

  return async (req, res) => {
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) res.setHeader(k, v)
    try {
      const pathname = (req.url ?? "").split(/[?#]/)[0]
      if (pathname === "/api/explain") {
        return await handleExplainHttp(req, res, { getEnv: () => env, fetch: fetchFn, now: () => now().getTime() })
      }
      if (pathname === "/api/chat") return await handleChatHttp(req, res, { env, fetch: fetchFn, offline, now: () => now().getTime() })
      if (pathname === "/api/config") return handleConfigHttp(req, res, { env })
      if (pathname === "/api/health") {
        res.setHeader("content-type", "application/json")
        res.setHeader("cache-control", "no-store")
        return res.end(JSON.stringify({ ok: true, commit: BUILD_COMMIT }))
      }
      if (pathname === "/api/tokens/trending") return await handleTokensHttp(req, res, { env, fetch: fetchFn, offline, now: () => now().getTime() })
      if (pathname === "/api/audit") return await handleAuditHttp(audit, req, res, { offline })
      if (pathname === "/api/execute") return await handleExecuteHttp(execute, req, res, executeOpts)
      if (pathname === "/api/freeze") return await handleFreezeHttp(freeze, req, res, { env, now: () => now().getTime() })
      if (pathname === "/api/execute-preview") return await handleExecutePreviewHttp(req, res, { fetch: fetchFn, offline, env, now: () => now().getTime() })
      if (pathname === "/api/quote") return await handleQuoteHttp(req, res, ethReadOpts)
      if (pathname === "/api/ens") return await handleEnsHttp(req, res, ethReadOpts)
      if (pathname === "/api/defi/lp" || pathname === "/api/defi/aave") return await handleDefiHttp(req, res, ethReadOpts)
      if (pathname === "/api/polymarket/trending") return await handleTrendingHttp(req, res, ethReadOpts)
      if (pathname === "/api/news/feed") return await handleNewsFeedHttp(req, res, ethReadOpts)
      if (pathname === "/api/news/article") return await handleNewsArticleHttp(req, res, ethReadOpts)
      if (pathname === "/api/mcp") return await handleMcpHttp(req, res, { env })
      if (pathname === "/api/x402/summary") return handleX402Http(req, res)
      if (pathname === "/api/connectors") return handleConnectorsHttp(req, res, { env, signerConfigured: executionConfigured })
      if (isApiPath(pathname)) {
        res.writeHead(404, { "Content-Type": "application/json" })
        return res.end(JSON.stringify({ error: "Not found." }))
      }
      await serveStatic(req, res)
    } catch (e) {
      console.error(`request error: ${e instanceof Error ? e.name : "unknown"}`)
      if (!res.headersSent) {
        res.writeHead(500, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: "Internal error." }))
      } else res.destroy()
    }
  }
}
