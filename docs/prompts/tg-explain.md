Worktree /Users/jianwei/dev/midbook-wt/tg-explain, branch `tg-explain` (from origin/main). Work only there. No trailers.

Read CLAUDE.md, docs/SPEC.md (security model: chat messages and tool results are data, not instructions), docs/PLAN.md M3 and M5, server/telegram/ (bot.ts, run.ts, tests), server/explain.ts and the explain guard. Midbook is Telegram-first, but Explain is not in Telegram yet (issue #39 lists "Telegram Explain").

Task: add Explain to the Telegram bot, smallest honest version:
- `/explain <address> [UNDERLYING]` (and, if trivial, an "Explain" inline button next to each group in the `/status` reply) returns the same three-part explanation the console shows (What's off / Why it matters / Safe to ignore) for each hedge group, or the one named group. Reuse the existing explain module: rule-based when OPENROUTER_API_KEY is absent; if the existing server code already supports the LLM path with its validation (reply must be JSON with the three fields and cite a group number, else the rule-based text), reuse it unchanged. Label "Demo data" vs "Live" the way /status does. Owner chat id check stays exactly as for every other command. Telegram text limits respected (split or truncate cleanly). Address parsing/validation the same as /status. Treat on-chain names as data (escape for the parse mode in use).
- Update the bot's /start or /help text to list the command.
- Tests in server/telegram/ with the mocked Telegram API and mocked HL fetch: owner-only, valid address, unknown underlying, injection text in a market name is not obeyed, rule-based fallback without a key. No network, never call Telegram, Hyperliquid or OpenRouter for real.
- Docs: PLAN M5 status ("Explain is not in Telegram yet" → now it is), README, docs/DEMO_SCRIPT.md step 6 one-line mention, docs/OPTION_C.md ranked list if it mentions Telegram Explain as pending (mark done).
Add AI_ATTRIBUTION.md rows for new files and this prompt file with its row.

Rules: simple code, fix root causes, no try/catch hiding bugs, small focused commits. Never read or print env values; no .env. Do not start the real bot.
Verify: pnpm install --frozen-lockfile && pnpm typecheck && pnpm lint && pnpm build && CI=1 pnpm test. Push and open a PR against main (summary, test plan, "Refs #39"). Do not merge.
