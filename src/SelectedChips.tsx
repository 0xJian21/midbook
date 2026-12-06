import { useSyncExternalStore } from "react"
import { BarChart3, Coins, Newspaper, X } from "lucide-react"
import type { ChatAttachment } from "@/lib/chatClient"
import { getSelected, removeSelected, subscribeSelected } from "@/lib/signals/selection"

const labelOf = (a: ChatAttachment) => (a.kind === "news" ? a.title : a.kind === "market" ? a.question : `${a.symbol} · ${a.name}`)

// One attached signal as a chip. Third-party text, shown as text only.
export function AttachmentChip({ a, onRemove }: { a: ChatAttachment; onRemove?: () => void }) {
  const Icon = a.kind === "news" ? Newspaper : a.kind === "market" ? BarChart3 : Coins
  return (
    <li className="flex max-w-[16rem] min-w-0 items-center gap-1.5 rounded-full border border-raised bg-background/60 py-1 pr-1 pl-1.5 text-xs" data-testid="attachment-chip">
      {a.image ? (
        <img src={a.image} alt="" referrerPolicy="no-referrer" className="size-5 shrink-0 rounded-full object-cover" />
      ) : (
        <Icon className="ml-0.5 size-3.5 shrink-0 text-accent" aria-hidden="true" />
      )}
      <span className="min-w-0 truncate text-foreground/90" title={labelOf(a)}>
        {labelOf(a)}
      </span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove: ${labelOf(a)}`}
          className="grid size-5 shrink-0 place-items-center rounded-full text-subtle outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      ) : (
        <span className="w-1" />
      )}
    </li>
  )
}

// The signals ticked in the right panel, waiting to go with the next message.
export function SelectedChips() {
  const selected = useSyncExternalStore(subscribeSelected, getSelected)
  if (selected.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-1.5 px-1 pb-2" aria-label="Attached to your next message" data-testid="selected-chips">
      {selected.map((a) => (
        <AttachmentChip key={a.kind === "news" ? a.url : a.id} a={a} onRemove={() => removeSelected(a)} />
      ))}
    </ul>
  )
}
