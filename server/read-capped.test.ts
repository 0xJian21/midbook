import { expect, it } from "vitest"
import { readCapped } from "./read-capped.ts"

const streamed = (chunks: string[], onCancel = () => {}) => {
  const queue = chunks.map((c) => new TextEncoder().encode(c))
  return new Response(
    new ReadableStream({
      pull: (c) => {
        const next = queue.shift()
        if (next) c.enqueue(next)
        else c.close()
      },
      cancel: onCancel,
    }),
  )
}

it("returns a body of exactly the cap in full", async () => {
  expect(await readCapped(streamed(["abc", "de"]), 5)).toEqual({ text: "abcde", truncated: false })
})

it("cuts a longer body at the cap and cancels the rest of the download", async () => {
  let cancelled = false
  const res = streamed(["abc", "def", "ghi", "jkl"], () => (cancelled = true))
  expect(await readCapped(res, 5)).toEqual({ text: "abcde", truncated: true })
  expect(cancelled).toBe(true)
})

it("reads a multi-byte character split across chunks", async () => {
  const [a, b] = [new Uint8Array([0xe2, 0x82]), new Uint8Array([0xac])]
  const body = new ReadableStream({ start: (c) => (c.enqueue(a), c.enqueue(b), c.close()) })
  expect(await readCapped(new Response(body), 10)).toEqual({ text: "€", truncated: false })
})

it("treats a response without a body as empty", async () => {
  expect(await readCapped(new Response(null), 5)).toEqual({ text: "", truncated: false })
})
