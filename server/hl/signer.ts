// The one place a signing key is read. Demo: the box testnet API wallet signs in place of your wallet
// (option B fallback). Option C, a fresh one-time key approved by your wallet, needs a wallet
// signature and is not built yet; it replaces this function.
import { privateKeyToAccount } from "viem/accounts"
import { HlError, type TypedDataSigner } from "./exchange.ts"

// The key is read from process.env at call time, inside the server, and never returned, logged or
// put in an error. Only the L1 Agent message can be signed through it (see signL1).
export function demoSigner(): TypedDataSigner {
  return {
    async signTypedData(td) {
      const key = process.env.HL_TESTNET_AGENT_KEY
      if (!key || !/^0x[0-9a-fA-F]{64}$/.test(key)) throw new HlError("signer_unavailable")
      return privateKeyToAccount(key as `0x${string}`).signTypedData(td)
    },
  }
}
