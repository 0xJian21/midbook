// The signals the user ticked in the right panel (v4): they show as chips above the chat input and go with the
// next message. One shared list for the page; cleared once sent. Third-party text, rendered as text only.
import type { ChatAttachment } from "../chatClient"

export const MAX_SELECTED = 6
const keyOf = (a: ChatAttachment) => (a.kind === "news" ? `n:${a.url}` : a.kind === "market" ? `m:${a.id}` : `t:${a.id}`)

let selected: ChatAttachment[] = []
const listeners = new Set<() => void>()
const set = (next: ChatAttachment[]) => {
  selected = next
  listeners.forEach((l) => l())
}

export const getSelected = () => selected
export const subscribeSelected = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}
export const isSelected = (a: ChatAttachment) => selected.some((x) => keyOf(x) === keyOf(a))
// Adds or removes one. Returns false when the list is full.
export function toggleSelected(a: ChatAttachment): boolean {
  if (isSelected(a)) return set(selected.filter((x) => keyOf(x) !== keyOf(a))), true
  if (selected.length >= MAX_SELECTED) return false
  set([...selected, a])
  return true
}
export const removeSelected = (a: ChatAttachment) => set(selected.filter((x) => keyOf(x) !== keyOf(a)))
export const takeSelected = () => {
  const out = selected
  set([])
  return out
}

// Adds one, as a drop does: a second drop of the same card keeps it on. Returns false when the list is full.
export function addSelected(a: ChatAttachment): boolean {
  if (isSelected(a)) return true
  return toggleSelected(a)
}

// The card being dragged from the right panel, so a drop on the chat attaches exactly what "Add" would.
let dragging: ChatAttachment | null = null
export const setDragging = (a: ChatAttachment | null) => void (dragging = a)
export const takeDragging = () => {
  const out = dragging
  dragging = null
  return out
}
