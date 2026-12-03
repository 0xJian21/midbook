import { describe, expect, it } from "vitest"
import { HcsConfigError } from "./config.ts"
import { createSdkClient } from "./sdk-client.ts"

const KEY_WORD = "not-a-key-zz-sentinel"

describe("createSdkClient env handling", () => {
  it("is lazy: constructing without env does not throw", () => {
    expect(() => createSdkClient({})).not.toThrow()
  })

  it("names the missing variable", async () => {
    const c = createSdkClient({ HEDERA_PRIVATE_KEY: KEY_WORD })
    await expect(c.submitMessage("0.0.1", "x")).rejects.toThrow("HEDERA_ACCOUNT_ID is missing")
    const d = createSdkClient({ HEDERA_ACCOUNT_ID: "0.0.2" })
    await expect(d.submitMessage("0.0.1", "x")).rejects.toThrow("HEDERA_PRIVATE_KEY is missing")
  })

  it("reports a malformed key or account id without echoing the value", async () => {
    const bad = createSdkClient({ HEDERA_ACCOUNT_ID: "0.0.2", HEDERA_PRIVATE_KEY: KEY_WORD })
    const err = await bad.submitMessage("0.0.1", "x").catch((e: unknown) => e)
    expect(err).toBeInstanceOf(HcsConfigError)
    expect((err as Error).message).toBe("HEDERA_PRIVATE_KEY is malformed")
    expect((err as Error).message).not.toContain(KEY_WORD)

    const badId = createSdkClient({ HEDERA_ACCOUNT_ID: "nope", HEDERA_PRIVATE_KEY: KEY_WORD })
    await expect(badId.submitMessage("0.0.1", "x")).rejects.toThrow("HEDERA_ACCOUNT_ID is malformed")
  })
})
