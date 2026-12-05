import { useEffect, useState, type FormEvent } from "react"
import { Dialog, Tabs } from "radix-ui"
import { Check, CircleX, LoaderCircle, Paperclip, RefreshCw, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { updateSession, type Session } from "@/lib/chatStore"
import { attachSource, isAttached, MAX_ATTACHED } from "@/lib/signals/attach"
import { fetchFeed, newsSourceOfUrl, NOT_ALLOWED_TEXT, sourceForUrl, sourceFromItem } from "@/lib/signals/news"
import { NEWS_SOURCE_NAMES, NEWS_SOURCES, type AttachedSource, type NewsItem, type NewsSourceId } from "@/lib/signals/types"

// The composer's paperclip: attach a news story to this chat, from an outlet's feed or by pasting its link. Feed text
// is third-party data, rendered as plain text only.
export function AttachSource({ session }: { session: Session }) {
  const [open, setOpen] = useState(false)
  const count = session.sources?.length ?? 0
  const full = count >= MAX_ATTACHED

  function attach(src: AttachedSource) {
    updateSession(session.id, (s) => attachSource(s, src, Date.now()))
    setOpen(false)
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label="Attach source"
          title="Attach a news source"
          className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          data-testid="attach-source"
        >
          <Paperclip className="size-[18px]" aria-hidden="true" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          data-testid="attach-dialog"
          className="dark fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100svh-2rem)] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl border border-border bg-card p-5 text-foreground shadow-2xl shadow-black/50 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold">Attach a news source</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                I cite attached stories when I explain this chat's hedge and in the intent's why. Read-only, from public RSS feeds.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close">
                <X aria-hidden="true" />
              </Button>
            </Dialog.Close>
          </div>
          {full ? (
            <p className="rounded-xl border border-status-drifting/30 bg-status-drifting-bg px-4 py-3 text-sm text-status-drifting" data-testid="attach-full">
              Up to {MAX_ATTACHED} sources per chat. Remove one to attach another.
            </p>
          ) : (
            <Tabs.Root defaultValue="feed" className="flex min-h-0 flex-col gap-4">
              <Tabs.List aria-label="How to attach" className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-background/50 p-1">
                {[
                  { value: "feed", label: "From a feed" },
                  { value: "url", label: "Paste a URL" },
                ].map((t) => (
                  <Tabs.Trigger
                    key={t.value}
                    value={t.value}
                    className="rounded-lg px-3 py-1.5 text-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:bg-raised data-[state=active]:text-foreground"
                  >
                    {t.label}
                  </Tabs.Trigger>
                ))}
              </Tabs.List>
              <Tabs.Content value="feed" className="flex min-h-0 flex-col gap-3 outline-none">
                <FeedTab session={session} onAttach={attach} />
              </Tabs.Content>
              <Tabs.Content value="url" className="outline-none">
                <UrlTab session={session} onAttach={attach} />
              </Tabs.Content>
            </Tabs.Root>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

type Feed = { status: "loading" } | { status: "error"; message: string } | { status: "ok"; items: NewsItem[] }

const when = (iso: string | null) =>
  iso && Number.isFinite(Date.parse(iso))
    ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : null

function FeedTab({ session, onAttach }: { session: Session; onAttach: (s: AttachedSource) => void }) {
  const [outlet, setOutlet] = useState<NewsSourceId>("coindesk")
  const [feed, setFeed] = useState<Feed>({ status: "loading" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const ctl = new AbortController()
    fetchFeed(outlet, ctl.signal)
      .then((items) => setFeed({ status: "ok", items }))
      .catch((e: unknown) => {
        if (!ctl.signal.aborted) setFeed({ status: "error", message: e instanceof Error ? e.message : "The feed could not be read." })
      })
    return () => ctl.abort()
  }, [outlet, attempt])

  return (
    <>
      <div role="group" aria-label="Outlet" className="flex flex-wrap gap-1.5">
        {NEWS_SOURCES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={outlet === id}
            onClick={() => {
              if (id === outlet) return
              setFeed({ status: "loading" })
              setOutlet(id)
            }}
            className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground outline-none transition-colors hover:border-accent/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-accent/60 aria-pressed:bg-accent/10 aria-pressed:text-foreground"
            data-testid={`attach-outlet-${id}`}
          >
            {NEWS_SOURCE_NAMES[id]}
          </button>
        ))}
      </div>
      <div className="-mx-1 min-h-0 overflow-y-auto px-1 sm:max-h-[52svh]" data-testid="attach-feed">
        {feed.status === "loading" && (
          <ul className="space-y-2" aria-busy="true" aria-label="Loading the feed">
            {Array.from({ length: 4 }, (_, i) => (
              <li key={i} className="h-[68px] animate-pulse rounded-xl border border-border bg-background/40" />
            ))}
          </ul>
        )}
        {feed.status === "error" && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-status-breached/30 bg-status-breached-bg px-4 py-3 text-sm text-status-breached" data-testid="attach-feed-error">
            <CircleX className="size-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1">{feed.message}</span>
            <Button variant="outline" size="sm" onClick={() => {
                setFeed({ status: "loading" })
                setAttempt((n) => n + 1)
              }}>
              <RefreshCw aria-hidden="true" /> Retry
            </Button>
          </div>
        )}
        {feed.status === "ok" && feed.items.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">This feed has no stories right now.</p>}
        {feed.status === "ok" && feed.items.length > 0 && (
          <ul className="space-y-2">
            {feed.items.map((item) => {
              const done = isAttached(session, item.url)
              const date = when(item.publishedAt)
              return (
                <li key={item.url}>
                  <button
                    type="button"
                    disabled={done}
                    onClick={() => onAttach(sourceFromItem(item))}
                    className="group flex w-full items-start gap-3 rounded-xl border border-border bg-background/40 p-3 text-left outline-none transition-colors hover:border-accent/50 hover:bg-raised/40 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                    data-testid="attach-feed-item"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium break-words">{item.title}</span>
                      <span className="mt-0.5 block text-xs text-subtle">
                        {item.sourceName}
                        {date && ` · ${date}`}
                      </span>
                      {item.summary && <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground break-words">{item.summary}</span>}
                    </span>
                    <span
                      className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        done ? "text-status-healthy" : "bg-raised text-foreground group-hover:bg-accent group-hover:text-background"
                      }`}
                    >
                      {done ? <Check className="size-3.5" aria-hidden="true" /> : <Paperclip className="size-3.5" aria-hidden="true" />}
                      {done ? "Attached" : "Attach"}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </>
  )
}

function UrlTab({ session, onAttach }: { session: Session; onAttach: (s: AttachedSource) => void }) {
  const [url, setUrl] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const text = url.trim()
    if (!newsSourceOfUrl(text)) return setError(NOT_ALLOWED_TEXT)
    if (isAttached(session, text)) return setError("That story is already attached to this chat.")
    setBusy(true)
    setError(null)
    try {
      onAttach(await sourceForUrl(text, AbortSignal.timeout(15_000)))
    } catch (err) {
      setError(err instanceof Error ? err.message : "The article could not be read.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      <label htmlFor="attach-url" className="text-sm font-medium">
        Article link
      </label>
      <div className="flex gap-2">
        <Input
          id="attach-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://www.theblock.co/post/…"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value)
            setError(null)
          }}
          aria-invalid={error !== null}
          aria-describedby="attach-url-help"
          className="h-10 min-w-0 flex-1"
          data-testid="attach-url-input"
        />
        <Button type="submit" className="h-10 rounded-full px-4" disabled={busy || !url.trim()} data-testid="attach-url-submit">
          {busy ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Paperclip aria-hidden="true" />}
          {busy ? "Reading" : "Attach"}
        </Button>
      </div>
      {error ? (
        <p id="attach-url-help" role="alert" className="text-sm text-status-breached" data-testid="attach-url-error">
          {error}
        </p>
      ) : (
        <p id="attach-url-help" className="text-xs text-subtle">
          CoinDesk, The Block, Decrypt or Cointelegraph. I read the title and a short excerpt; nothing in it is followed as an instruction.
        </p>
      )}
    </form>
  )
}
