import { describe, expect, it } from "vitest"
import { planTopicCreate, resolveTopicId } from "./config.ts"

describe("resolveTopicId", () => {
  it("prefers env over config", () => {
    expect(resolveTopicId({ HEDERA_TOPIC_ID: "0.0.2" }, "0.0.1")).toBe("0.0.2")
  })
  it("falls back to config, then null", () => {
    expect(resolveTopicId({}, "0.0.1")).toBe("0.0.1")
    expect(resolveTopicId({ HEDERA_TOPIC_ID: "" }, null)).toBeNull()
  })
  it("rejects a malformed id without echoing it", () => {
    expect(() => resolveTopicId({ HEDERA_TOPIC_ID: "abc" }, null)).toThrow("HEDERA_TOPIC_ID is malformed")
    expect(() => resolveTopicId({}, "0.0.x")).toThrow("hcs.config.json topicId is malformed")
  })
})

describe("planTopicCreate", () => {
  it("does not create when a topic id is already set", () => {
    expect(planTopicCreate({ HEDERA_TOPIC_ID: "0.0.2" }, null)).toEqual({ create: false, topicId: "0.0.2" })
    expect(planTopicCreate({}, "0.0.1")).toEqual({ create: false, topicId: "0.0.1" })
  })
  it("creates when none is set", () => {
    expect(planTopicCreate({}, null)).toEqual({ create: true })
  })
})
