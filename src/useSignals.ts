import { useState, type DragEvent } from "react"
import { useLocation, useNavigate } from "react-router"
import { createSession, findSession, saveSession, updateSession } from "@/lib/chatStore"
import { sendMessage } from "@/lib/chatRun"
import { attachSource, isAttached, MAX_ATTACHED } from "@/lib/signals/attach"
import { marketPrompt, parseSignal, SIGNAL_MIME, type Signal } from "@/lib/signals/drop"

// The chat the user is looking at, if any.
export const chatIdOf = (pathname: string) => pathname.match(/^\/app\/c\/([^/]+)/)?.[1] ?? null

// Puts a signal into a chat: a story is attached (cited in explain and the intent's why), a market asks for the
// prediction-market hedge. With no chat open, a new one is started. Returns a short result for the status line.
export function useApplySignal() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  return (signal: Signal): string => {
    let id = chatIdOf(pathname)
    if (!id || !findSession(id)) {
      const s = createSession(Date.now())
      saveSession(s)
      id = s.id
      navigate(`/app/c/${s.id}`)
    }
    if (signal.kind === "market") {
      void sendMessage(id, marketPrompt(signal.market), { userInitiated: true })
      return "Asked the chat about this market."
    }
    const s = findSession(id)!
    if (isAttached(s, signal.source.url)) return "Already attached to this chat."
    if ((s.sources?.length ?? 0) >= MAX_ATTACHED) return `Up to ${MAX_ATTACHED} sources per chat.`
    updateSession(id, (x) => attachSource(x, signal.source, Date.now()))
    return "Attached to this chat."
  }
}

// Drop target props for the chat: accepts a signal dragged from the panel.
export function useSignalDrop() {
  const apply = useApplySignal()
  const [over, setOver] = useState(false)
  return {
    over,
    props: {
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes(SIGNAL_MIME)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "copy"
        setOver(true)
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
      },
      onDrop: (e: DragEvent) => {
        setOver(false)
        const signal = parseSignal(e.dataTransfer.getData(SIGNAL_MIME))
        if (!signal) return
        e.preventDefault()
        apply(signal)
      },
    },
  }
}

