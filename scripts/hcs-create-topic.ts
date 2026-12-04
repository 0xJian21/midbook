// Creates the ONE Hedera TESTNET audit topic, unless a topic id is already configured.
import { readFileSync, writeFileSync } from "node:fs"
import { hashscanTopicUrl } from "../src/lib/audit/client.ts"
import { CONFIG_PATH, HcsConfigError, planTopicCreate, readConfigTopicId } from "../server/hcs/config.ts"
import { createSdkClient } from "../server/hcs/sdk-client.ts"

async function main() {
  const plan = planTopicCreate(process.env, readConfigTopicId())
  if (!plan.create) {
    console.log(`Topic already configured: ${plan.topicId}`)
    console.log(hashscanTopicUrl(plan.topicId))
    return
  }

  const client = createSdkClient(process.env)
  try {
    let topicId: string
    try {
      topicId = await client.createTopic()
    } catch (e) {
      // Fixed messages only: config errors and hcs_topic_create_failed carry no SDK text.
      console.error(e instanceof HcsConfigError ? e.message : "Topic creation failed (hcs_topic_create_failed).")
      process.exitCode = 1
      return
    }
    // Print before writing the config, so the id is not lost if the write fails.
    console.log(`Created testnet topic ${topicId}`)
    console.log(hashscanTopicUrl(topicId))
    const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"))
    writeFileSync(CONFIG_PATH, JSON.stringify({ ...config, topicId }, null, 2) + "\n")
    console.log("Saved it to hcs.config.json")
  } finally {
    client.close()
  }
}

await main()
