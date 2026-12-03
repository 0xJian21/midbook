// Creates the ONE Hedera TESTNET audit topic, unless a topic id is already configured.
import { readFileSync, writeFileSync } from "node:fs"
import { hashscanTopicUrl } from "../src/lib/audit/client.ts"
import { CONFIG_PATH, planTopicCreate, readConfigTopicId } from "../server/hcs/config.ts"
import { createSdkClient } from "../server/hcs/sdk-client.ts"

const plan = planTopicCreate(process.env, readConfigTopicId())

if (!plan.create) {
  console.log(`Topic already configured: ${plan.topicId}`)
  console.log(hashscanTopicUrl(plan.topicId))
} else {
  const client = createSdkClient(process.env)
  try {
    const topicId = await client.createTopic()
    const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"))
    writeFileSync(CONFIG_PATH, JSON.stringify({ ...config, topicId }, null, 2) + "\n")
    console.log(`Created testnet topic ${topicId} and saved it to hcs.config.json`)
    console.log(hashscanTopicUrl(topicId))
  } finally {
    client.close()
  }
}
