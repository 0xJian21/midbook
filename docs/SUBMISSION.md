# ETHGlobal Agentic Markets submission (paste-ready)

## Project name
Midbook

## Tagline
An agent for your whole on-chain portfolio: it reads your positions, explains what's off in dollars, and hedges with one approval.

## Short description
Midbook watches Hyperliquid basis traders (spot long, perp short) and Uniswap LPs. It reads your wallets keylessly,
groups each spot balance with its perp short, checks drift, funding, liquidation distance and your caps, and explains
what's off in plain dollars ("you hold 103 SOL; if SOL drops 10% you lose $1,030; after this order the short pays it
back"). Every fix is an intent you approve once: a single-use approval, then one order on Hyperliquid testnet, capped
at $500 per order and $2,000 per day. Every intent, approval and fill is written to a Hedera consensus topic and signed
off by the agent's ENS name, midbook.eth. It never holds keys and can never withdraw.

## How it's made
- **Frontend:** Vite, React 19, TypeScript, Tailwind 4, Radix, Recharts; Playwright and Vitest (165+ e2e, 1,500+ unit tests).
- **Agent:** an OpenRouter model with a fixed set of read-only tools (positions, funding, news, Polymarket odds, Uniswap
  quote, ENS) and two card tools (draft an intent, open the hedge calculator). Tool output is treated as untrusted data;
  the model can only propose; the app checks the caps and the user approves.
- **Hyperliquid:** the public info API for positions, marks, funding and fills; execution is one IOC order on
  Hyperliquid **testnet** by a labelled testnet signer after the single-use approval. Mainnet is refused in code.
- **Hedera:** a testnet HCS topic (0.0.11719294) holds every intent, approval, rejection and fill; the app re-reads
  them from the public mirror node (Verify) and links HashScan.
- **Uniswap v3:** LP positions read on Ethereum with plain eth_calls (NonfungiblePositionManager, Factory, slot0, owed
  fees by a static collect), delta and IL computed in the app and hedged with a Hyperliquid short; QuoterV2 spot check.
- **ENS:** the agent's name midbook.eth on Sepolia, resolved live, with its text records as its agent card; wallets
  can be added by ENS name.
- **Privy** for email or wallet sign-in (a nonce signature only, never a trade signature).
- Hosted on Vercel: the static build plus one Node function that runs the same API handler as the local server.

## Partner prizes
- **Uniswap: Build with Uniswap.** Reads a wallet's v3 LP positions on-chain, computes the LP's ETH delta and IL, and
  hedges it with a Hyperliquid perp short stated as an intent; QuoterV2 spot check. Files and lines in the README
  ("Uniswap integration"); developer feedback in FEEDBACK.md and the feedback form.
- **ENS: AI Agents with ENSv2.** midbook.eth (Sepolia) is the agent's identity on every Hedera receipt, and its text
  records (description, url, hedera-topic, permissions) are the agent card in Settings → Agent, read live, so other
  agents and marketplaces can discover what it does and may do. Next: a subname per user as their agent's ID.
- **Hedera** (if entered): the HCS audit trail of every agent action, with mirror-node Verify. We do not claim the
  "Smartest DeFi Agent" DeFi-action requirement: execution is on Hyperliquid testnet, not Hedera.

## Links
- Live demo: https://midbook-beige.vercel.app
- Repo: https://github.com/0xJian21/midbook
- Demo video: (upload link)

## AI attribution
Built by the Midbook team with Claude Code. Every AI-written file is listed in AI_ATTRIBUTION.md with its author and
notes; the prompts are in PROMPT.md and docs/prompts/; the spec and plan are docs/SPEC.md and docs/PLAN.md.
