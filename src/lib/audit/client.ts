import type { AuditEnvelope } from "./audit.ts"

// Server-side HCS writer. The real one lives in server/hcs/sdk-client.ts; no SDK import here.
export interface HcsClient {
  submitMessage(
    topicId: string,
    message: string,
  ): Promise<{ sequenceNumber: number; consensusTimestamp: string | null }>
}

export type AuditListItem = {
  sequenceNumber: number
  consensusTimestamp: string | null
  envelope: AuditEnvelope
}

// Response of GET /api/audit.
export type AuditResponse = {
  configured: boolean
  network: "testnet"
  topicId: string | null
  events: AuditListItem[]
}

export const hashscanTopicUrl = (topicId: string) => `https://hashscan.io/testnet/topic/${topicId}`
export const hashscanMessageUrl = (topicId: string, sequenceNumber: number) =>
  `${hashscanTopicUrl(topicId)}/message/${sequenceNumber}`
