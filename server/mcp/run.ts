// Entry point: `pnpm mcp`. Stdio MCP server, read-only. No HTTP, no payments.
import { serveStdio } from "./stdio.ts"

const env = { MIDBOOK_AGENT_ENS: process.env.MIDBOOK_AGENT_ENS }
await serveStdio(process.stdin, process.stdout, { env })
