// Reads at most `maxBytes` of a fetched body, then stops (the rest is never downloaded). For third-party
// responses whose size we do not control. `truncated` says whether the body was longer than the cap.
export async function readCapped(res: Response, maxBytes: number): Promise<{ text: string; truncated: boolean }> {
  if (!res.body) return { text: "", truncated: false }
  const reader = res.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  let truncated = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (size + value.length > maxBytes) {
      chunks.push(value.subarray(0, maxBytes - size))
      truncated = true
      await reader.cancel()
      break
    }
    chunks.push(value)
    size += value.length
  }
  return { text: new TextDecoder("utf-8").decode(Buffer.concat(chunks)), truncated }
}
