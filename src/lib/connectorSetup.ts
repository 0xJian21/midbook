// "How to connect" for each connector in the Plugins modal: the steps and a sample config. Never a value. Signer,
// operator and bot settings are not even named here (the src/ guards forbid it): the sample points to .env.example.
export type Setup = { steps: string[]; config: string; lang: "env" | "json" | "text" }

export const SETUP: Record<string, Setup> = {
  hyperliquid: {
    steps: [
      "Nothing to set for reads: Midbook uses the public info API with no key.",
      "Paste a Hyperliquid address in chat, or add it to a Portfolio cluster.",
      "Testnet execute only: the operator sets an already-approved testnet API wallet in the server's env.",
    ],
    config: "# Read: no config\n# Testnet execute: the operator's testnet API wallet,\n# set in the server env only (see .env.example)",
    lang: "env",
  },
  uniswap: {
    steps: ["Quotes are a read-only eth_call to QuoterV2.", "Optionally point it at your own Ethereum RPC."],
    config: "# Optional; empty uses the keyless public default\nMIDBOOK_ETH_RPC_URL=https://your-rpc.example",
    lang: "env",
  },
  ens: {
    steps: ["Resolves names and avatars read-only over the same Ethereum RPC.", "Optionally give the agent its own ENS name."],
    config: "MIDBOOK_AGENT_ENS=yourname.eth",
    lang: "env",
  },
  hedera: {
    steps: [
      "Reading the audit log needs nothing: it is the public testnet mirror node.",
      "Posting needs a testnet operator account; create the topic once.",
      "Run pnpm hcs:create-topic, then set the topic id.",
    ],
    config: "# Testnet operator account: server env only (see .env.example)\npnpm hcs:create-topic\npnpm hcs:post --address 0x… --underlying HYPE --spot 1000 --perp 980",
    lang: "text",
  },
  mcp: {
    steps: ["Run the stdio server with pnpm mcp, or call POST /api/mcp.", "Add it to your MCP client's config. Read-only tools only."],
    config: JSON.stringify({ mcpServers: { midbook: { command: "pnpm", args: ["mcp"] } } }, null, 2),
    lang: "json",
  },
  x402: {
    steps: ["GET /api/x402/summary answers HTTP 402 with the payment terms.", "Midbook does not settle payments: there is nothing to configure."],
    config: "curl -i https://<your-midbook>/api/x402/summary\n# HTTP/1.1 402 Payment Required",
    lang: "text",
  },
  telegram: {
    steps: ["Create a bot with @BotFather.", "Set the token and your numeric chat id, then run pnpm bot.", "Alerts arrive with Approve and Reject buttons."],
    config: "# Bot token and owner chat id: server env only (see .env.example)\npnpm bot",
    lang: "env",
  },
  openrouter: {
    steps: ["Without a key, Explain gives the rule-based text and says so.", "Set a key to get the LLM explanation."],
    config: "# LLM key: server env only (see .env.example)\nMIDBOOK_LLM_MODEL=anthropic/claude-haiku-5.5",
    lang: "env",
  },
  polymarket: {
    steps: ["Keyless public Gamma API, read-only.", "Midbook never trades on Polymarket: suggestions and the hedge leg are previews."],
    config: "# No key to set",
    lang: "env",
  },
  news: {
    steps: ["Free RSS from CoinDesk, The Block, Decrypt and Cointelegraph.", "Attach a story to a chat from the paperclip or the News panel."],
    config: "# No key to set",
    lang: "env",
  },
}

export const GENERIC_SETUP: Setup = {
  steps: ["Expose the venue's read tools over MCP.", "Register it as a connector; it starts read-only.", "Any action goes through an intent and a single-use approval."],
  config: JSON.stringify({ mcpServers: { "your-venue": { url: "https://your-venue.example/mcp" } } }, null, 2),
  lang: "json",
}
