import { describe, expect, it, vi } from "vitest"

const SECRET = "sdk-detail-sentinel-0xabc"

// The SDK transaction fails with a message that could carry sensitive detail. No network is touched.
vi.mock("@hashgraph/sdk", async (importActual) => {
  const actual = await importActual<typeof import("@hashgraph/sdk")>()
  class FailingTopicCreate {
    setTopicMemo() {
      return this
    }
    setSubmitKey() {
      return this
    }
    async execute(): Promise<never> {
      throw new Error(SECRET)
    }
  }
  return { ...actual, TopicCreateTransaction: FailingTopicCreate }
})

const { PrivateKey } = await import("@hashgraph/sdk")
const { createSdkClient } = await import("./sdk-client.ts")

describe("createTopic", () => {
  it("rethrows SDK failures as a fixed code without the SDK message", async () => {
    const client = createSdkClient({
      HEDERA_ACCOUNT_ID: "0.0.2",
      HEDERA_PRIVATE_KEY: PrivateKey.generateECDSA().toStringRaw(),
    })
    const err = await client.createTopic().catch((e: unknown) => e)
    client.close()
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toBe("hcs_topic_create_failed")
    expect((err as Error).cause).toBeUndefined()
    expect(String(err)).not.toContain(SECRET)
  })
})
