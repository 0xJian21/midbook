You are implementing Midbook M10 (ENS identity, read-only) in the git worktree at /workspace/midbook-m10, branch `m10-ens` (from origin/main, bed2e66, which already includes M9 Uniswap quotes #26). Commit your own work with git in small commits. Never push, never touch the remote, never switch to or commit on main, never rebase or force-push, never set or use any API key or token, never read, print or echo any secret value. Stay inside this worktree.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish.

This prompt file (`docs/prompts/m10-ens.md`) and its AI_ATTRIBUTION row will already be committed when you start. Do not amend that commit. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode. Do not start M11 MCP/x402.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, AI_ATTRIBUTION.md, README.md, .env.example, the M9 quote stack (`server/quote/quote.ts`, `server/quote/vite-plugin.ts`), `src/lib/format.ts` (`shortAddress`), the watchlist UI in `src/Console.tsx`, and Telegram `server/telegram/status.ts` first. Follow the attribution rules. Subtract before adding. Build only M10 as PLAN and SPEC define it, plus the avatar display described below. Keep user-visible wording as "intent". No quantum-proof or AI-proof claims. Iris owns design: minimal UI only, no redesign.

## Exact scope (PLAN + SPEC)

PLAN M10: "ENS name for agent and user identity in console, Telegram, and MCP metadata."
Acceptance: "names resolve and display; fallback is the short address."

SPEC: "ENS name as identity for the agent and for the user (display in console and Telegram, and the agent's published identity for the MCP API)."

## What to build

- **Read-only resolve** of a primary ENS name (and, when present, the avatar text record / URL) for a 0x address, via a keyless public Ethereum JSON-RPC `eth_call`. Same transport and env as M9: reuse `DEFAULT_ETH_RPC_URL` and `MIDBOOK_ETH_RPC_URL`. Extract a tiny shared helper (URL default, and a thin `eth_call` if both call sites need it) so quote and ENS do not each invent a second RPC. Do not change M9 quote behaviour. Do not add a new env name for the RPC, a second default URL, or any `VITE_` secret.
- No wallet, no signing, no registrations, no set-name, no new API keys or paid services. If the only workable path needs a key or a paid gateway, STOP, commit nothing further, and print what it would need. Do not add a key.
- If a public RPC blocks browser CORS, do the resolve in Vite dev-server middleware (same pattern as `/api/quote`): never import `server/` from `src/`. Document that the ENS route is dev-server only (not preview, unless you also mount it there). `MIDBOOK_AUDIT_OFFLINE=1` must not touch the network (same as `/api/quote`).
- **User identity, console:** on a watchlist row, show the resolved name in place of (or clearly next to) the short address. Keep the full 0x address in `title` / aria-labels. If a resolvable avatar URL is available, show a small avatar next to the name; if the image fails, drop it and keep the name. On resolve failure or no primary name, fall back to `shortAddress` with no invented name. Demo view (`/app?demo=1`) has no real address: do not invent an ENS name for it.
- **User identity, Telegram:** `/status` (and any other user-facing line that currently prints a raw address as identity) should show the ENS name when resolved, otherwise the short address. Existing Telegram tests stay green; mock the resolver there.
- **Agent identity:** do not hardcode an ENS name Midbook does not own. Optional non-secret env, name only in `.env.example` (e.g. `MIDBOOK_AGENT_ENS`), for the agent's ENS. When set and resolved, show it minimally in the console header and the Telegram help/start line; when unset or unresolved, keep the "Midbook" label. For MCP metadata: do not build M11. Export a small helper (e.g. `agentIdentity`) that M11 can call later, and mention that in README/PLAN only.
- Use a current, canonical ENS resolution path (Universal Resolver or registry + resolver, with a forward check so a reverse name is only shown if it still points at that address). Verify contract addresses; do not guess. Adding a library such as viem is allowed only if it stays read-only (no wallet/connectors), remains keyless, and is clearly justified; prefer a small raw `eth_call` like M9 if that is correct and smaller.
- Handle RPC / resolution failure gracefully. Never invent a name.

## Docs

Update PLAN M10 with a short status line for what landed (where names show, keyless resolve, reuse of the M9 RPC env, smoke script, MCP deferred). One SPEC sentence only if it would otherwise be wrong. Drop "ENS identity" from the README "not shipped" list and add a short paragraph. Mention the smoke script and env names (names only).

## Tests and finish

- Unit tests mock the RPC / resolve helper: primary name, no name, failed RPC, avatar present/absent, and the forward-check / fallback-to-short-address cases.
- Playwright: `/app` with a mocked ENS route, not demo, so a watchlist row shows a name (and avatar if you render one) for a fixture address, and another address with no name still shows `shortAddress`. Existing watchlist, layout and other Playwright tests stay green. You do not need to write the reviewer screenshot files under `/workspace`.
- Add one opt-in live smoke script (e.g. `pnpm ens:smoke`) that resolves one well-known mainnet address or name (document which) via the shared RPC and prints the name and avatar URL or a clear "no avatar". It must not run as part of CI or `pnpm test`. Do not call it from tests. The reviewer will run it once.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and Playwright (new ENS spec plus existing watchlist/console tests at minimum; `pnpm test` if time allows).
- Record new or substantially edited files in the Files table of `AI_ATTRIBUTION.md` in the same commit as the file when you can. Do not put file rows in the Prompts used section.

Print a finish report: commits (SHA + subject) from the already-committed prompt onward; how resolution works (contracts, chain, shared RPC, whether a dev-server route exists); where names and avatars appear; how failure and no-name look; the agent-identity helper and env; the smoke script command and the exact address or name it resolves; unit and Playwright counts; anything you refused because it needed a key.
