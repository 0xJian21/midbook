# v7 task prompt (Jian, Dec 6 2026, ~21:20 MYT), summarised

Work on PR #80 (v6-demo), CI green, don't merge; one report at the end. Testnet only, M6 caps, no new keys, no real
money, no mainnet orders, no VPS. Screenshots in docs/screenshots/v7/. Redeploy after each fix group and re-check in a
fresh Playwright context.

- A (blocks the demo): confirm the tunnel serves v6-demo (expose the commit, e.g. /api/health); signed-out Portfolio
  and LP must open on the demo wallets with data, with Playwright tests; the Signals edge drag barely resizes; re-verify
  the signed-in sample portfolio → SOL intent → Approve → testnet fill → Hedera receipts, Run in chat and the token chip.
- B (prizes): Uniswap FEEDBACK.md and a README section with file and line links; ENS from the live resolve only, an
  agent card from text records in Settings, docs/ENS_RECORDS.md and a README section; Hedera "Smartest DeFi Agent": one
  real Hedera testnet DeFi action in ≤60 min, or write exactly what it would take; PRIZES.md with the requirements.
- C: update the demo script with a pre-record checklist; an /intro slides page if time; docs/SUBMISSION.md; repo check
  and this prompt in docs/prompts/.
