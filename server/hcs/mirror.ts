import { parseAuditMessage } from "../../src/lib/audit/audit.ts"
import type { AuditListItem } from "../../src/lib/audit/client.ts"
import { TOPIC_ID_RE } from "./config.ts"

const MIRROR = "https://testnet.mirrornode.hedera.com"

const TIMESTAMP_RE = /^\d+\.\d{9}$/

// Mirror-node messages are untrusted input: each is validated and invalid ones are dropped.
export async function fetchTopicMessages(
  topicId: string,
  { fetch }: { fetch: typeof globalThis.fetch },
): Promise<AuditListItem[]> {
  if (!TOPIC_ID_RE.test(topicId)) throw new Error("topic_id_invalid")
  const res = await fetch(`${MIRROR}/api/v1/topics/${topicId}/messages?order=desc&limit=25`, {
    signal: AbortSignal.timeout(5000),
  })
  if (!res.ok) throw new Error(`mirror_http_${res.status}`)
  const body: unknown = await res.json()
  const messages = (body as { messages?: unknown }).messages
  if (!Array.isArray(messages)) return []

  const items: AuditListItem[] = []
  for (const m of messages) {
    if (typeof m !== "object" || m === null) continue
    const { message, sequence_number, consensus_timestamp } = m as Record<string, unknown>
    if (typeof message !== "string") continue
    if (typeof sequence_number !== "number" || !Number.isSafeInteger(sequence_number) || sequence_number <= 0) continue
    if (typeof consensus_timestamp !== "string" || !TIMESTAMP_RE.test(consensus_timestamp)) continue
    const envelope = parseAuditMessage(Buffer.from(message, "base64").toString("utf8"))
    if (!envelope) continue
    items.push({
      sequenceNumber: sequence_number,
      consensusTimestamp: consensus_timestamp,
      envelope,
    })
  }
  return items
}
