import { ExternalLink, Newspaper, X } from "lucide-react"
import { citation } from "@/lib/signals/cite"
import type { AttachedSource } from "@/lib/signals/types"

// News sources are third-party text: rendered as plain text only, links open in a new tab with no opener or referrer.
// Every stored link was checked to be https on an allowed outlet (src/lib/signals/attach.ts).

// The sources pinned to a chat, above the input. Each opens the story and can be removed.
export function SourceChips({ sources, onRemove }: { sources: AttachedSource[]; onRemove: (url: string) => void }) {
  if (sources.length === 0) return null
  return (
    <div className="mb-2.5 flex flex-wrap items-center gap-2" data-testid="source-chips">
      <span className="sr-only">Attached sources:</span>
      <ul className="contents">
        {sources.map((s) => (
          <li
            key={s.url}
            className="flex max-w-full min-w-0 items-center rounded-full border border-raised bg-panel/90 text-xs shadow-[0_4px_20px_-10px_rgba(0,0,0,0.6)] sm:max-w-[22rem]"
            data-testid="source-chip"
          >
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              title={s.title}
              className="flex min-w-0 items-center gap-1.5 rounded-full py-1.5 pr-1 pl-3 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Newspaper className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
              <span className="shrink-0 font-medium text-foreground">{s.sourceName}</span>
              <span className="min-w-0 truncate text-muted-foreground">{s.title}</span>
            </a>
            <button
              type="button"
              onClick={() => onRemove(s.url)}
              aria-label={`Remove source: ${s.title}`}
              className="mr-1 grid size-6 shrink-0 place-items-center rounded-full text-subtle outline-none transition-colors hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              data-testid="source-chip-remove"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <span className="text-xs text-subtle">Cited when I explain this chat.</span>
    </div>
  )
}

// The "Sources" row under an explanation: the attached stories it was given, as links.
export function SourceLinks({ sources }: { sources: AttachedSource[] }) {
  if (sources.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-0.5" data-testid="explain-sources">
      <span className="text-xs font-medium text-muted-foreground">Sources</span>
      <ul className="contents">
        {sources.map((s) => (
          <li key={s.url} className="min-w-0 max-w-full">
            <a
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-w-0 items-center gap-1.5 rounded-full border border-raised/80 bg-panel/60 px-2.5 py-1 text-xs text-muted-foreground outline-none transition-colors hover:border-accent/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              data-testid="explain-source-link"
            >
              <span className="min-w-0 truncate">{citation(s)}</span>
              <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
