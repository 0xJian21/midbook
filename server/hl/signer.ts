// The one place a signing key is read. Demo: the box testnet API wallet signs in place of your wallet
// (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet
// signature and is not built yet; it replaces this function.
import { privateKeyToAccount } from "viem/accounts"
import { HlError, type TypedDataSigner } from "./exchange.ts"

type Env = Record<string, string | undefined>

// True when the server env has a demo key at all; /api/execute answers not_configured otherwise.
export const demoSignerConfigured = (env: Env = process.env) => Boolean(env.HL_TESTNET_AGENT_KEY)

// The key is read from server env (process.env by default) at call time and never returned, logged
// or put in an error. Only the L1 Agent message can be signed through it (see signL1).
export function demoSigner(env: Env = process.env): TypedDataSigner {
  return {
    async signTypedData(td) {
      const key = env.HL_TESTNET_AGENT_KEY
      if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new HlError("signer_unavailable")
      return privateKeyToAccount(key as `0x${string}`).signTypedData(td)
    },
  }
}
