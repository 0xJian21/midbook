# Console polish (branch `console-polish`)

Task prompt from Jian's orchestrating agent (Claude Code, Opus), summarised:

Small, careful polish pass on `/app?demo=1` for the demo video (1440x900, and phones at 390x844). Not a redesign: keep the components, colours and layout system.

1. The left sidebar is empty apart from a "Sidebar" placeholder. Make the demo state look intentional with the smallest change that looks finished (for example the product name and links), or collapse it when empty.
2. The "Testnet order size (USD, optional): state new intents at this notional instead of the full drift gap, still checked by M6" label wraps above an input with no placeholder. Make it one compact row: short label "Testnet order size (USD)", a placeholder such as "full drift", and the longer explanation as muted helper text. Keep `data-testid="intent-notional"` and update tests that assert the old label.
3. Screenshot the page before and after (1440x900 and 390x844, also with the SOL intent stated and approved and the ETH intent denied) and fix other small visual issues: alignment, spacing, truncation, wrapping, overflow at 390.

Do not change numbers, the "Demo data" / "Live" / "Testnet" labels, security copy, or behaviour. Every test must still pass. Record changed files in AI_ATTRIBUTION.md. Verify with install, typecheck, lint, build and `pnpm test`, then push and open a PR against main without merging.
