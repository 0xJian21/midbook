You are updating planning docs only for Midbook, an ETHGlobal Agentic Markets hackathon project. You are in a git worktree at /workspace/midbook-docs on branch `docs-model-b` (from origin/main, 97dcca4). Commit your own work with git in 1 to 3 small commits. Never push, never touch the remote, never switch to or commit on main, never set or use any API key or token. Stay inside /workspace/midbook-docs: do not read, write, or run commands in /workspace/midbook, /workspace/midbook-m6, /workspace/midbook-m8, /workspace/midbook-landing, or any other Midbook folder.

Git identity is already configured locally (0xJian21 <75770793+0xJian21@users.noreply.github.com>). Do not change it. Do not add Co-Authored-By or any "Generated with" trailers to commit messages. If a hook or tool adds them, amend (or recommit) to strip them before you finish. Do not push.

Read CLAUDE.md, docs/SPEC.md, docs/PLAN.md, and AI_ATTRIBUTION.md first and follow their attribution rules. This is a docs-only change: do not touch application code, tests, config, CI, or CLAUDE.md. Make no quantum-resistant, quantum-proof, or AI-proof claims. Keep the edits tight: change only what this decision requires. Do not rewrite unrelated milestone status, day targets, or other SPEC sections except where they would otherwise contradict the new model. Do not run /pstack, /mattpocock-skills, /tdd, /implement, or poteto-mode.

## The decision (do not invent extra rationale)

Jian's own decision, 5:16 AM MYT on 4 December 2026: execution model B.

- The user connects their wallet only to sign each drafted move: one action and one signature.
- There is no Hyperliquid agent wallet and no standing trade key.
- The agent wallet stays a possible later opt-in tier, not the default and not part of this milestone.
- Reason for the decision: no standing trade key.

## 1. docs/SPEC.md

Rewrite security model item #1 and the permission tiers so they match model B. Mention the agent wallet only as a possible future opt-in tier.

Substance for item #1 (keep it one tight numbered item; you may tighten the wording, but do not drop any of these points):
- Per-move signed execution, not a standing agent/API wallet.
- The user connects their wallet only to sign each drafted move: one action, one signature.
- No Hyperliquid agent wallet and no standing trade key.
- Midbook never holds or stores the user's private key; the wallet extension signs locally.
- Only order actions are built, so withdraw and transfer are impossible by construction.
- An HL agent wallet remains a possible later opt-in tier, not the default.

Do not keep the old claim that "the user's main key never touches Midbook" — that was true of the agent-wallet model. The user now signs with their connected wallet, but Midbook still never holds the key.

Substance for permission tiers:
- T0 Read: unchanged (public address data only. No keys. Phase 1).
- T1 Propose: unchanged in spirit (the agent drafts hedge fixes; a human approves; no execution and no signature request).
- T2 Approved execution: after a human approves a draft, and only after M6 caps and allowlist allow it, the connected wallet is asked to sign exactly that approved draft. One action, one signature. No standing trade key.
- T3 Auto within caps: a possible later opt-in (may use an agent wallet in that future tier). Off by default and not required for the hackathon.
- Moving up a tier is still always an explicit user action, never an agent request.

Leave security model items 2–5, partner tracks, problem, user, other core concepts, surfaces, and out of scope unchanged unless a phrase would now be false. Do not add quantum or AI-proof language.

## 2. docs/PLAN.md

Rename M7 from "Agent-wallet execution (needs Jian's explicit OK)" to "Per-move signed execution".

Rewrite the M7 body to say:
- The connected wallet signs exactly the approved draft (one action, one signature).
- The withdraw/transfer path is impossible by construction because only order actions get built.
- M6 caps and allowlist remain the gate before any signature request is shown.
- M7 is held until M4 and M6 are merged.
- Before any build, a signing spike is required: how an injected wallet (wagmi/viem) can sign HL order actions (EIP-712; check HL's chainId and phantom-agent signing quirks with MetaMask or Rabby).
- Any real signed order needs Jian's explicit OK for that exact action, testnet first.

Keep an acceptance line, updated for the new model (connected-wallet per-move signing, revoke/disconnect, withdraw/transfer impossible by construction, testnet first only after Jian's OK for that exact action).

Add a decision-log entry dated 2026-12-04 (MYT) with the decision and its reason (no standing trade key). If PLAN has no decision-log section yet, add a short "## Decision log" section (do not invent other historical entries). Record: execution model B; user connects their wallet only to sign each drafted move, one action and one signature; no HL agent wallet and no standing trade key; agent wallet remains a possible later opt-in tier; reason: no standing trade key; decided by Jian at 5:16 AM MYT on 2026-12-04.

Do not retitle or rewrite other milestones. You may add a brief status line under M7 that it is held. Leave day targets and the cut line as they are, except a minimal wording fix if they still say M7 is agent-wallet execution in a way that would now be false (live execution still needs Jian's OK).

## 3. Prompt record and attribution

Save this prompt verbatim as `docs/prompts/docs-model-b.md`.

Update `AI_ATTRIBUTION.md` in the same style as existing rows:
- Rows for the edited docs (`docs/SPEC.md`, `docs/PLAN.md`) noting this model-B docs update by Claude Code.
- A row for `docs/prompts/docs-model-b.md`.
- A short "Prompts used" entry that points at that file.

Add each attribution row in the same commit as the file it describes, following repo convention.

## Commits

Make 1 to 3 small commits. A clean split, if you use three:
1. SPEC: security model item #1 and permission tiers.
2. PLAN: rename M7, rewrite its body, add the decision-log entry.
3. Prompt file and remaining attribution / prompts-used entry.

Two commits is also fine (SPEC+PLAN, then prompt/attribution). Commit messages: imperative, short, no trailers. Verify `git log --format='%an <%ae>%n%cn <%ce>%n%B'` for your commits: author and committer are 0xJian21 <75770793+0xJian21@users.noreply.github.com>, and there are no Co-Authored-By or "Generated with" trailers.

Do not push. When finished, print: the commit log (`git log --oneline origin/main..HEAD`), the new security model item #1 text, the new M7 heading, and a brief list of files changed.
