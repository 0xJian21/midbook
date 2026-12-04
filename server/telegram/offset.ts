// The getUpdates offset, persisted so a restart neither replays confirmed updates nor skips unseen ones.
import { readFileSync, renameSync, writeFileSync } from "node:fs"

export const DEFAULT_OFFSET_FILE = "./.midbook-telegram-offset"

const isOffset = (n: number) => Number.isSafeInteger(n) && n >= 0

// Missing, empty or corrupt file means 0.
export function loadOffset(path: string): number {
  let text: string
  try {
    text = readFileSync(path, "utf8").trim()
  } catch {
    return 0
  }
  if (!/^\d+$/.test(text)) return 0
  const n = Number(text)
  return isOffset(n) ? n : 0
}

// Atomic: write a temp file, then rename over the target.
export function saveOffset(path: string, n: number): void {
  if (!isOffset(n)) throw new Error("Offset must be a non-negative integer")
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, String(n))
  renameSync(tmp, path)
}
