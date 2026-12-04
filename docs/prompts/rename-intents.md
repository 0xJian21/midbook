You are renaming Midbook's user-visible "draft" / "drafted move" language to "intent" in the git worktree at /workspace/midbook-intents, branch `rename-intents` (from origin/main, 53465b1, which already includes #24 polish-labels-scroll). Commit your own work with git in small commits. Never push, never touch the remote, never switch to or commit on main, never rebase or force-push, never set or use any API key or token, never read, print or echo any secret value. Stay inside this worktree.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish.

This prompt file (`docs/prompts/rename-intents.md`) and its AI_ATTRIBUTION row will already be committed when you start. Do not amend that commit. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, AI_ATTRIBUTION.md, README.md, docs/DEMO_SCRIPT.md, and the current UI, Telegram, and audit label code first. Follow the attribution rules. Subtract before adding. No restyle, no card redesign, no behaviour change. Iris owns design. This is a labels-only rename.

## The product wording

The flow to express, everywhere a person reads it: the user or AI states an intent, M6 checks it, then the user approves or signs.

Rename user-visible "draft" / "drafted" / "drafted move" wording to "intent" language. Suggested labels (use these unless a shorter label already fits the same control):

- Icon / button currently labelled "Draft" (aria-label and title in `HedgeGroups.tsx`): "State intent"
- Draft card heading `Draft: ETH` → `Intent: ETH`
- Card status "Drafted" → "Intent stated"
- Audit kind badge "Drafted" → "Intent stated"
- If the unused type label "Draft event" (`LABELS.draft_event` in `AuditLog.tsx`) could be shown, change it to "Intent"
- Telegram message prefix `Draft: ${describeDraft(...)}` → `Intent: ${describeDraft(...)}`
- Telegram callback answer "Draft expired" → "Intent expired"
- README, docs/DEMO_SCRIPT.md, docs/KEYS.md, docs/DEPLOY.md, docs/SPEC.md, docs/PLAN.md, CLAUDE.md: user-facing product language only (what a person sees or is told to click). Keep milestone ids such as M4. The security model may say "intent" instead of "drafted move". No quantum-proof or AI-proof claims. Do not invent features.

Keep Approve and Reject button labels (they describe approving or rejecting the intent). Keep Denied / Approved / Rejected when those words describe the decision, unless the string itself contains "draft" (e.g. do not invent "Intent approved" unless the current string is "Draft approved").

## STABLE: do not change the wire

Keep all of these exactly as they are today:

- HCS event types and kinds (`draft_event`, `kind: "drafted" | "denied" | "approved" | "rejected"`)
- JSON keys, API payloads, callback_data (e.g. `a:${id}`, `r:${id}`), query params
- File names, TypeScript types and identifiers (`Draft`, `DraftCard`, `describeDraft`, `toDraftAuditEvent`, `data-testid` values such as `draft-approve-ETH`, env names)
- Operator / developer log lines that are not shown to the user (e.g. `Audit posted kind=drafted`) unless a test is asserting a user-visible string

Rename an internal identifier only if it is trivially backward-safe and truly necessary; prefer not to.

## Old events must still render

Events already on Hedera testnet topic 0.0.11719294 use the old codes (e.g. `type: "draft_event"`, `kind: "drafted"`). The panel must still render those as "Intent stated" (and the other kind labels as today, if unchanged). Add a unit or Playwright test that feeds a stored event with the old codes (kind `"drafted"`, etc.) and asserts the human labels. Do not migrate or rewrite historical payloads.

## Tests

- Update Playwright and unit assertions that check user-visible copy ("Draft:", "Drafted", "Draft expired", "Click Draft", DEMO_SCRIPT wording, audit badges). Leave assertions on wire values (`kind: "drafted"`, callback_data, event types) alone.
- Add the old-event-code rendering test above.
- Existing behaviour tests (caps, approve/reject, Telegram decide path, audit posting) must still pass.
- Run `pnpm typecheck`, `pnpm lint`, `pnpm test:unit`, and Playwright (`e2e` tests that cover the console, draft/intent card, audit panel, and Telegram message text at minimum; `pnpm test` if time allows).
- Record new or substantially edited files in the Files table of `AI_ATTRIBUTION.md` in the same commit as the file when you can. Do not put file rows in the Prompts used section.

You do not need to write the reviewer screenshot files under `/workspace`; the reviewer will capture those.

## Finish report

Print: commits (SHA + subject) from the already-committed prompt onward; a list of user-visible strings you changed; anything you considered and left unchanged, and why (especially wire/identifiers); the old-event test you added; unit and Playwright counts and whether they passed.
