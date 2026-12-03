// Posts ONE group_detected audit event to the configured Hedera TESTNET topic.
// Usage: pnpm hcs:post --address 0x… --underlying HYPE --spot 1000 --perp 990
import { parseArgs } from "node:util"
import type { AuditEvent } from "../src/lib/audit/audit.ts"
import { hashscanMessageUrl } from "../src/lib/audit/client.ts"
import { readConfigTopicId, resolveTopicId } from "../server/hcs/config.ts"
import { createSdkClient } from "../server/hcs/sdk-client.ts"
import { createAuditService } from "../server/hcs/service.ts"

const USAGE = "usage: pnpm hcs:post --address 0x… --underlying HYPE --spot <usd> --perp <usd>"

export function buildGroupEvent(argv: string[]): AuditEvent {
  const { values } = parseArgs({
    args: argv,
    options: {
      address: { type: "string" },
      underlying: { type: "string" },
      spot: { type: "string" },
      perp: { type: "string" },
    },
  })
  const { address, underlying, spot, perp } = values
  if (!address || !underlying || !spot || !perp) throw new Error(USAGE)
  const spotNotionalUsd = Number(spot)
  const perpShortNotionalUsd = Number(perp)
  if (Number.isNaN(spotNotionalUsd) || Number.isNaN(perpShortNotionalUsd)) throw new Error(USAGE)
  return { type: "group_detected", address, underlying, spotNotionalUsd, perpShortNotionalUsd }
}

async function main() {
  const event = buildGroupEvent(process.argv.slice(2))
  const topicId = resolveTopicId(process.env, readConfigTopicId())
  if (topicId === null) {
    console.error("No topic id: run `pnpm hcs:create-topic` first, or set HEDERA_TOPIC_ID.")
    process.exitCode = 1
    return
  }

  const client = createSdkClient(process.env)
  const service = createAuditService({
    client,
    fetch,
    getTopicId: () => topicId,
    now: () => new Date(),
  })
  try {
    const result = await service.post(event)
    if (!result.ok) {
      console.error(`Post failed: ${result.error}`)
      process.exitCode = 1
      return
    }
    console.log(`Posted to testnet topic ${result.topicId}, sequence ${result.sequenceNumber}`)
    console.log(hashscanMessageUrl(result.topicId, result.sequenceNumber))
  } finally {
    client.close()
  }
}

if (import.meta.main) await main()
