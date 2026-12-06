# The agent's ENS name on Sepolia (v4 Track 7)

Midbook reads the agent's identity from ENS, keyless: the name, then four text records. Nothing in the repo holds
a key or sends a transaction. Registering the name is a one-time step the operator does in the ENS app with a
Sepolia wallet and Sepolia test ETH. No mainnet ETH is involved.

## Register (operator, about 5 minutes, Sepolia only)
1. Open https://sepolia.app.ens.domains with a wallet on **Sepolia**. Get test ETH from a Sepolia faucet.
2. Register a parent name, e.g. `midbook.eth` (or any free `.eth` name on Sepolia).
3. On the parent, **Subnames → New subname**: `agent`, owned by the same wallet. This gives `agent.midbook.eth`.
4. On `agent.midbook.eth`, set the **ETH address** record to any address you control (the name only shows when it resolves).
5. Add these **text records** (Records → Edit → Text):

   | key | value |
   |---|---|
   | `description` | `Midbook: watches and hedges Hyperliquid basis trades. Testnet execution only, one approval per order.` |
   | `url` | the public app URL |
   | `hedera-topic` | the value of `HEDERA_TOPIC_ID`, e.g. `0.0.…` |
   | `permissions` | `Always ask · max $500 an order, $2,000 a day · Hyperliquid testnet only` |

## Point Midbook at it (server env, never `VITE_`)
```
MIDBOOK_AGENT_ENS=agent.midbook.eth
MIDBOOK_AGENT_ENS_CHAIN=sepolia
```
Restart the server. The name shows in the console sidebar (click it for the records), in Settings → Account, and on
every "Receipt on Hedera". If the name does not resolve, Midbook shows nothing and keeps the "Midbook" label.

Check it from the shell: `curl -s "$APP/api/ens?agent=1"`.
