// Opt-in live smoke test. Not part of CI or `pnpm test`. Run: pnpm ens:smoke
// Resolves the primary ENS name (and avatar) of 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 (vitalik.eth), mainnet.
// Keyless public RPC (or MIDBOOK_ETH_RPC_URL). Read-only; nothing is signed or sent.
import { resolveIdentity } from "../server/ens/ens.ts"

const address = "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
const r = await resolveIdentity(address, { fetch, rpcUrl: process.env.MIDBOOK_ETH_RPC_URL || undefined })
if (!r.ok) {
  console.error("ens lookup failed: rpc_failed")
  process.exit(1)
}
if (!r.identity) {
  console.error(`no verified primary name for ${address}`)
  process.exit(1)
}
console.log(`${address} -> ${r.identity.name}`)
console.log(`avatar: ${r.identity.avatar ?? "no avatar"}`)
