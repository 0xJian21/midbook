import { useState, type DragEvent } from "react"
import type { ChatAttachment } from "@/lib/chatClient"
import { sourceForUrl } from "@/lib/signals/news"
import { addSelected, MAX_SELECTED, takeDragging } from "@/lib/signals/selection"
import { parseSignal, SIGNAL_MIME } from "@/lib/signals/drop"

// The chat the user is looking at, if any.
export const chatIdOf = (pathname: string) => pathname.match(/^\/app\/c\/([^/]+)/)?.[1] ?? null

// A link dropped from another tab: only https on the news allowlist, resolved to its story like "Paste a URL".
function droppedUrl(e: DragEvent): string | null {
  const raw = (e.dataTransfer.getData("text/uri-list") || e.dataTransfer.getData("text/plain")).split("\n")[0]?.trim() ?? ""
  return /^https:\/\/\S+$/.test(raw) ? raw : null
}

// Drop target props for the chat. A drop does exactly what "Add" does: the card or the story joins the chips above
// the input and goes with your next message, in the chat you are in. It never starts a new chat or sends anything.
export function useSignalDrop() {
  const [over, setOver] = useState(false)
  const [status, setStatus] = useState("")
  const accepts = (e: DragEvent) => e.dataTransfer.types.includes(SIGNAL_MIME) || e.dataTransfer.types.includes("text/uri-list")
  const add = (a: ChatAttachment) => setStatus(addSelected(a) ? "" : `Up to ${MAX_SELECTED} at a time.`)
  return {
    over,
    status,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!accepts(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
        setOver(true)
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      },
      onDrop: (e: DragEvent) => {
        setOver(false)
        if (!accepts(e)) return
        e.preventDefault()
        const card = takeDragging()
        if (card) return add(card)
        const signal = parseSignal(e.dataTransfer.getData(SIGNAL_MIME))
        if (signal?.kind === "news") return add({ kind: "news", title: signal.source.title, sourceName: signal.source.sourceName, url: signal.source.url, excerpt: signal.source.excerpt })
        const url = droppedUrl(e)
        if (!url) return
        setStatus("Reading the link…")
        sourceForUrl(url, AbortSignal.timeout(15_000)).then(
          (s) => add({ kind: "news", title: s.title, sourceName: s.sourceName, url: s.url, excerpt: s.excerpt }),
          (err: unknown) => setStatus(err instanceof Error ? err.message : "That link could not be read."),
        )
      },
    },
  }
}
