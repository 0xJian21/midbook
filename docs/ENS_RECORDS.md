# ENS text records to publish on midbook.eth (Sepolia)

The app reads these live through `/api/ens?agent=1` (`server/ens/ens.ts`, `agentIdentity`) and shows them in
Settings → Agent and on every Hedera receipt. Nothing is filled in by hand: until a record is set, the card says
"Not set on the name yet". Values must be at most 200 characters, plain text.

| Key | Value |
|---|---|
| `description` | `Midbook: an agent for your on-chain portfolio. Reads Hyperliquid, Uniswap and Polymarket; states each hedge as an intent you approve once.` |
| `url` | `https://github.com/0xJian21/midbook` |
| `hedera-topic` | `0.0.11719294` |
| `permissions` | `Hyperliquid testnet only. $500 per order, $2,000 per day. One single-use approval per move. Never withdraws.` |

The `url` is the repo because the quick-tunnel demo URL changes when the tunnel restarts; set it to the live demo URL
instead if you prefer, and update it when the URL changes.

## In the ENS app (easiest)

1. Open https://sepolia.app.ens.domains/midbook.eth with the wallet that owns the name (Sepolia network).
2. Records → Edit records → Text → add the four keys above → Save, and confirm the one transaction (Sepolia ETH).
3. Check: `curl -s "$APP/api/ens?agent=1"` shows the four records, and Settings → Agent shows them.

## With Foundry `cast` (alternative)

```sh
RPC=https://ethereum-sepolia-rpc.publicnode.com
NODE=$(cast namehash midbook.eth)
# The resolver set on the name (ENS registry, same address on Sepolia and mainnet):
RESOLVER=$(cast call 0x00000000000C2E074eC69A0dFb2997BA6C7d2e1e "resolver(bytes32)(address)" $NODE --rpc-url $RPC)
for kv in \
  "description|Midbook: an agent for your on-chain portfolio. Reads Hyperliquid, Uniswap and Polymarket; states each hedge as an intent you approve once." \
  "url|https://github.com/0xJian21/midbook" \
  "hedera-topic|0.0.11719294" \
  "permissions|Hyperliquid testnet only. \$500 per order, \$2,000 per day. One single-use approval per move. Never withdraws."; do
  cast send $RESOLVER "setText(bytes32,string,string)" $NODE "${kv%%|*}" "${kv#*|}" --rpc-url $RPC --interactive
done
```

`--interactive` asks for the owner's key in the terminal; never put it in a file, an env var in history, or a chat.
If the name is wrapped (NameWrapper), the owner must still be the account that sends; the resolver call is the same.
