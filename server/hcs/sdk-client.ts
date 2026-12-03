import {
  AccountId,
  Client,
  PrivateKey,
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
} from "@hashgraph/sdk"
import type { HcsClient } from "../../src/lib/audit/client.ts"
import { HcsConfigError } from "./config.ts"

type Env = Record<string, string | undefined>

// Raw 32-byte ECDSA hex (with or without 0x) or a DER hex string. No fallback between formats.
function parseKey(raw: string): PrivateKey {
  const hex = raw.startsWith("0x") ? raw.slice(2) : raw
  try {
    if (/^[0-9a-fA-F]{64}$/.test(hex)) return PrivateKey.fromStringECDSA(hex)
    if (/^30[0-9a-fA-F]+$/.test(hex)) return PrivateKey.fromStringDer(hex)
  } catch {
    // Fall through to the generic error: the SDK message could echo key material.
  }
  throw new HcsConfigError("HEDERA_PRIVATE_KEY is malformed")
}

function connect(env: Env): { client: Client; key: PrivateKey } {
  const account = env.HEDERA_ACCOUNT_ID
  const rawKey = env.HEDERA_PRIVATE_KEY
  if (!account) throw new HcsConfigError("HEDERA_ACCOUNT_ID is missing")
  if (!rawKey) throw new HcsConfigError("HEDERA_PRIVATE_KEY is missing")
  let accountId: AccountId
  try {
    accountId = AccountId.fromString(account)
  } catch {
    throw new HcsConfigError("HEDERA_ACCOUNT_ID is malformed")
  }
  const key = parseKey(rawKey)
  // Testnet only, by construction.
  const client = Client.forTestnet().setOperator(accountId, key)
  return { client, key }
}

export type SdkClient = HcsClient & {
  createTopic(): Promise<string>
  close(): void
}

// Built lazily so reading the topic never needs credentials.
export function createSdkClient(env: Env): SdkClient {
  let conn: { client: Client; key: PrivateKey } | undefined
  const get = () => (conn ??= connect(env))

  return {
    async submitMessage(topicId, message) {
      const { client } = get()
      const response = await new TopicMessageSubmitTransaction().setTopicId(topicId).setMessage(message).execute(client)
      const receipt = await response.getReceipt(client)
      // The mirror node supplies the consensus timestamp.
      return { sequenceNumber: Number(receipt.topicSequenceNumber), consensusTimestamp: null }
    },

    // Submit key = operator key, so only Midbook can post. No admin key.
    async createTopic() {
      const { client, key } = get()
      try {
        const response = await new TopicCreateTransaction()
          .setTopicMemo("midbook audit log (testnet)")
          .setSubmitKey(key.publicKey)
          .execute(client)
        const receipt = await response.getReceipt(client)
        if (!receipt.topicId) throw new Error("no topic id in receipt")
        return receipt.topicId.toString()
      } catch {
        // Fixed code only: the SDK message is not echoed.
        throw new Error("hcs_topic_create_failed")
      }
    },

    close() {
      conn?.client.close()
    },
  }
}
