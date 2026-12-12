import type { AuditEnvelope } from "./audit.ts"

export type AuditListItem = {
  sequenceNumber: number
  envelope: AuditEnvelope
}

// Response of GET /api/audit. `configured` is false when the server runs offline: no trail is kept then.
export type AuditResponse = {
  configured: boolean
  events: AuditListItem[]
}
