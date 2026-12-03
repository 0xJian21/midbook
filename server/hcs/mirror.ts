import { parseAuditMessage } from "../../src/lib/audit/audit.ts"
import type { AuditListItem } from "../../src/lib/audit/client.ts"
import { TOPIC_ID_RE } from "./config.ts"

const MIRROR = "https://testnet.mirrornode.hedera.com"

// Mirror-node messages are untrusted input: each is validated and invalid ones are dropped.
export async function fetchTopicMessages(
  topicId: string,
  { fetch }: { fetch: typeof globalThis.fetch },
): Promise<AuditListItem[]> {
  if (!TOPIC_ID_RE.test(topicId)) throw new Error("topic_id_invalid")
  const res = await fetch(`${MIRROR}/api/v1/topics/${topicId}/messages?order=desc&limit=25`)
  if (!res.ok) throw new Error(`mirror_http_${res.status}`)
  const body: unknown = await res.json()
  const messages = (body as { messages?: unknown }).messages
  if (!Array.isArray(messages)) return []

  const items: AuditListItem[] = []
  for (const m of messages) {
    if (typeof m !== "object" || m === null) continue
    const { message, sequence_number, consensus_timestamp } = m as Record<string, unknown>
    if (typeof message !== "string" || typeof sequence_number !== "number") continue
    const envelope = parseAuditMessage(Buffer.from(message, "base64").toString("utf8"))
    if (!envelope) continue
    items.push({
      sequenceNumber: sequence_number,
      consensusTimestamp: typeof consensus_timestamp === "string" ? consensus_timestamp : null,
      envelope,
    })
  }
  return items
}
