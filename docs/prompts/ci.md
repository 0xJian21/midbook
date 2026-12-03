You are implementing the CI workflow for Midbook, an ETHGlobal Agentic Markets hackathon project. Work only in the current directory, which is a fresh copy of https://github.com/0xJian21/midbook at main (99c1ab4). There is no .git folder and you must not run git, commit, push, init a repo, or add remotes.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, package.json, playwright.config.ts, and AI_ATTRIBUTION.md first, and follow those rules. Simple code. No speculative abstractions. Write everything fresh. Do not read or copy from /workspace/midbook-proto, /workspace/midbook-landing, the brand kit, or any other Midbook folder.

Do not set, use, or ask for ANTHROPIC_API_KEY or any other secret. No secrets in files.

## Task

1. Write `.github/workflows/ci.yml`:
   - Triggers: `pull_request` (all) and `push` to `main`.
   - One job on `ubuntu-latest`.
   - Use pnpm with caching on Node 22 (Node 20 is also acceptable). Install pnpm (the repo uses pnpm 10; pin a pnpm 10.x version in the workflow, e.g. via `pnpm/action-setup`) *before* `actions/setup-node` so the pnpm cache works. Do not add a `packageManager` field to package.json unless you must.
   - Steps, in order: checkout, pnpm setup, Node setup with `cache: pnpm`, `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm exec playwright install --with-deps chromium`, `pnpm test`.
   - Do not add extra jobs, matrix builds, or unused actions. Keep the workflow short and conventional. Pin official actions to a major version tag (e.g. `actions/checkout@v5` or `@v4`, `actions/setup-node@v4` or `@v6`, `pnpm/action-setup@v4`).
   - GitHub Actions sets `CI=true`, which already makes Playwright start a fresh webServer (see playwright.config.ts). Do not change Playwright config or app source.

2. Save this prompt verbatim as `docs/prompts/ci.md` (create `docs/prompts/` if needed).

3. Add rows to `AI_ATTRIBUTION.md` for the new files (`.github/workflows/ci.yml` and `docs/prompts/ci.md`). Author: Claude Code. Keep the existing table and "Prompts used" section intact; append, do not rewrite history. You may add a short "CI workflow" prompts entry that points at `docs/prompts/ci.md` rather than pasting this whole prompt again.

4. Write `/workspace/b/COMMITS.md` (this path is outside the repo-file set: it is a note for the human committer, not something that should be treated as a project file). Propose 1 or 2 small commits, each with a commit message and the file list. Follow the project rule that an AI_ATTRIBUTION.md row is added in the same commit as the file it records. Do not mention COMMITS.md in the attribution file.

Do not change any other files. Do not run git. You may run `pnpm typecheck`, `pnpm lint`, or inspect files if useful; do not run the full Playwright suite unless you need to (the app is unchanged). When you are done, print a short summary of files written and the commit plan.
