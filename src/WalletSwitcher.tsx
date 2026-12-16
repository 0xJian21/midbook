import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode, type RefObject } from "react"
import { createPortal } from "react-dom"
import { AlertCircle, ChevronDown, Eye, KeyRound, MoreHorizontal, Wallet } from "lucide-react"
import { Popover } from "radix-ui"
import { BrandMark } from "@/BrandMark"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { shortAddress } from "@/lib/format"
import { useIsWide } from "@/lib/useIsWide"

export type VenueState = { id: "hyperliquid" | "polymarket"; status: "ok" | "loading" | "failed" }
export type SwitcherRow = {
  address: string
  name: string
  included: boolean
  signed: boolean
  avatar?: string | null
  venues: VenueState[]
  demo?: boolean
}

const VENUE_NAME = { hyperliquid: "Hyperliquid", polymarket: "Polymarket" } as const

// A deterministic blockie stand-in: two hues taken from the address.
function hues(address: string) {
  const n = parseInt(address.slice(2, 8), 16) || 0
  return [n % 360, (n >> 3) % 360]
}

export function WalletAvatar({ address, url, className = "size-6", testId = "ens-avatar" }: { address: string; url?: string | null; className?: string; testId?: string }) {
  const [failed, setFailed] = useState(false)
  if (url && !failed)
    return <img src={url} alt="" aria-hidden="true" referrerPolicy="no-referrer" className={`${className} shrink-0 rounded-full object-cover`} data-testid={testId} onError={() => setFailed(true)} />
  const [a, b] = hues(address)
  return <span aria-hidden="true" className={`${className} shrink-0 rounded-full`} style={{ background: `linear-gradient(135deg, hsl(${a} 40% 58%), hsl(${b} 40% 38%))` }} />
}

// Up to three overlapping avatars, then "+n".
export function AvatarStack({ wallets }: { wallets: { address: string; avatar?: string | null }[] }) {
  const shown = wallets.slice(0, 3)
  return (
    <span className="flex shrink-0 items-center" aria-hidden="true" data-testid="avatar-stack">
      {shown.map((w, i) => (
        <span key={w.address} className={`flex rounded-full ring-2 ring-background ${i > 0 ? "-ml-2.5" : ""}`}>
          <WalletAvatar address={w.address} url={w.avatar} className="size-8" testId="stack-avatar" />
        </span>
      ))}
      {wallets.length > shown.length && <span className="-ml-2.5 grid size-8 place-items-center rounded-full bg-[#18253A] text-xs text-[#8B99AE] ring-2 ring-background">+{wallets.length - shown.length}</span>}
    </span>
  )
}

export function WalletBadge({ signed, label }: { signed: boolean; label?: string }) {
  return signed ? (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#6E8BFF]/15 px-2 py-0.5 text-xs text-[#6E8BFF]" data-testid="badge-signed">
      <KeyRound className="size-3" aria-hidden="true" /> {label ?? "Signed in"}
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#18253A] px-2 py-0.5 text-xs text-[#8B99AE]" data-testid="badge-watch">
      <Eye className="size-3" aria-hidden="true" /> Watch-only
    </span>
  )
}

// The address box and Add. The validation message sits under the input, in the text colour with a caution icon.
export function AddWalletForm({
  draft,
  onDraft,
  error,
  resolving,
  onSubmit,
  autoFocus,
  inputRef,
}: {
  draft: string
  onDraft: (v: string) => void
  error: string | null
  resolving: boolean
  onSubmit: () => void
  autoFocus?: boolean
  inputRef?: RefObject<HTMLInputElement | null>
}) {
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        onSubmit()
      }}
      className="space-y-2"
    >
      <div className="flex gap-2">
        <Input ref={inputRef} aria-label="Wallet address" placeholder="0x… or name.eth" value={draft} onChange={(e) => onDraft(e.target.value)} spellCheck={false} autoFocus={autoFocus} />
        <Button type="submit" disabled={resolving}>
          {resolving ? "Resolving…" : "Add"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="flex items-start gap-1.5 text-sm text-[#E8EEF6]" data-testid="form-error">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[#F5B841]" aria-hidden="true" />
          {error}
        </p>
      )}
    </form>
  )
}

function VenueDot({ venue, onRetry }: { venue: VenueState; onRetry: () => void }) {
  const name = VENUE_NAME[venue.id]
  const failed = venue.status === "failed"
  const label = failed ? `${name} didn't answer · Retry` : venue.status === "loading" ? `${name} loading` : name
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={!failed}
      onClick={(e) => {
        e.stopPropagation()
        onRetry()
      }}
      className="relative grid size-5 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[#6E8BFF]"
      data-testid={`venue-${venue.id}`}
      data-status={venue.status}
    >
      <BrandMark id={venue.id} className={`size-4 rounded-md ${failed ? "opacity-50" : ""}`} />
      {venue.status === "loading" && <span className="absolute inset-0 animate-spin rounded-full border border-[#8B99AE] border-t-transparent motion-reduce:animate-none" aria-hidden="true" />}
      {failed && <span className="absolute inset-0 rounded-full border border-[#8B99AE]" aria-hidden="true" />}
    </button>
  )
}

type RowProps = {
  row: SwitcherRow
  onToggle: () => void
  onRename: (label: string) => void
  onRemove: () => void
  onRetry: () => void
}

function Row({ row, onToggle, onRename, onRemove, onRetry }: RowProps) {
  const [menu, setMenu] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [text, setText] = useState(row.name)
  const cancelled = useRef(false)
  const startRename = () => {
    cancelled.current = false
    setText(row.name)
    setMenu(false)
    setRenaming(true)
  }
  const save = () => {
    if (!cancelled.current) onRename(text)
    setRenaming(false)
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.target !== e.currentTarget) return
    const rows = [...(e.currentTarget.closest("ul")?.querySelectorAll<HTMLElement>("[data-wallet-row]") ?? [])]
    const at = rows.indexOf(e.currentTarget)
    if (e.key === "ArrowDown") rows[Math.min(rows.length - 1, at + 1)]?.focus()
    else if (e.key === "ArrowUp") rows[Math.max(0, at - 1)]?.focus()
    else if (e.key === " " && !row.demo) onToggle()
    else if (e.key === "F2" && !row.demo) startRename()
    else if (e.key === "Delete" && !row.demo) setConfirm(true)
    else return
    e.preventDefault()
  }
  const act = "flex w-full items-center rounded-md px-3 py-2 text-left text-sm text-[#E8EEF6] outline-none hover:bg-[#18253A] focus-visible:ring-2 focus-visible:ring-[#6E8BFF] max-lg:min-h-11"
  return (
    <li className="rounded-xl" data-testid="wallet-row">
      <div
        tabIndex={0}
        data-wallet-row
        onKeyDown={onKey}
        onClick={() => !row.demo && !renaming && onToggle()}
        className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-2 outline-none hover:bg-[#18253A]/60 focus-visible:ring-2 focus-visible:ring-[#6E8BFF] max-lg:min-h-16"
      >
        <Checkbox aria-label={`Include ${row.name}`} tabIndex={-1} checked={row.included} disabled={row.demo} className="size-5" />
        <WalletAvatar address={row.address} url={row.avatar} />
        <div className="min-w-0 flex-1">
          {renaming ? (
            <input
              autoFocus
              aria-label={`Rename ${row.name}`}
              maxLength={24}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onBlur={save}
              onKeyDown={(e) => {
                if (e.key === "Enter") save()
                else if (e.key === "Escape") {
                  cancelled.current = true
                  setRenaming(false)
                } else return
                e.preventDefault()
                e.stopPropagation()
              }}
              className="w-full rounded-md border border-[#6E8BFF] bg-transparent px-1.5 text-sm font-medium outline-none"
              data-testid="rename-input"
            />
          ) : (
            <p className="truncate text-sm font-medium" data-testid="address-row">
              {row.name}
            </p>
          )}
          <p className={`font-mono text-[#8B99AE] ${row.demo ? "text-[11px]" : "truncate text-xs"}`} data-testid="wallet-address-short">
            {row.demo ? "Demo book · invented numbers" : shortAddress(row.address)}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1">
          {row.venues.map((v) => (
            <VenueDot key={v.id} venue={v} onRetry={onRetry} />
          ))}
        </span>
        <span className="hidden sm:block">
          <WalletBadge signed={row.signed} />
        </span>
        {!row.demo && (
          <button
            type="button"
            aria-label={`More for ${row.name}`}
            aria-expanded={menu}
            onClick={(e) => {
              e.stopPropagation()
              setMenu((m) => !m)
            }}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-[#8B99AE] outline-none hover:bg-[#18253A] hover:text-[#E8EEF6] focus-visible:ring-2 focus-visible:ring-[#6E8BFF] max-lg:size-11"
            data-testid="wallet-menu"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="px-2 sm:hidden">
        <WalletBadge signed={row.signed} />
      </div>
      {menu && !confirm && (
        <ul role="menu" aria-label={`Actions for ${row.name}`} className="mx-2 mb-1 rounded-lg border border-[#18253A] bg-[#0B0F14]/60 p-1" data-testid="wallet-actions">
          <li role="none">
            <button type="button" role="menuitem" className={act} onClick={startRename}>
              Rename
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className={act}
              onClick={() => {
                void navigator.clipboard?.writeText(row.address)
                setMenu(false)
              }}
            >
              Copy address
            </button>
          </li>
          <li role="none">
            <a role="menuitem" className={act} href={`https://app.hyperliquid.xyz/explorer/${row.address}`} target="_blank" rel="noopener noreferrer">
              Open in explorer
            </a>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className={act}
              onClick={() => {
                setMenu(false)
                setConfirm(true)
              }}
            >
              Remove
            </button>
          </li>
        </ul>
      )}
      {confirm && (
        <p className="mx-2 mb-1 flex flex-wrap items-center gap-2 rounded-lg bg-[#0B0F14]/60 px-3 py-2 text-sm" data-testid="remove-confirm">
          <span className="min-w-0 flex-1 truncate">Remove {row.name}?</span>
          <Button type="button" size="sm" variant="secondary" onClick={onRemove}>
            Remove
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
        </p>
      )}
    </li>
  )
}

type Props = {
  rows: SwitcherRow[]
  counted: number
  demo: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  // The sheet or popover opened from "Add your wallet": the address input takes focus.
  focusAdd: boolean
  form: ReactNode
  onToggle: (address: string, included: boolean) => void
  onRename: (address: string, label: string) => void
  onRemove: (address: string) => void
  onRetry: (address: string) => void
}

const FOCUSABLE = "a[href], button:not([disabled]), input, [tabindex]:not([tabindex='-1'])"

function Sheet({ onClose, focusAdd, children }: { onClose: () => void; focusAdd: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    const target = focusAdd ? el?.querySelector<HTMLElement>("input[aria-label='Wallet address']") : el?.querySelector<HTMLElement>(FOCUSABLE)
    target?.focus()
  }, [focusAdd])
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") return onClose()
    if (e.key !== "Tab") return
    const items = [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])]
    const [first, last] = [items[0], items[items.length - 1]]
    if (e.shiftKey && document.activeElement === first) last.focus()
    else if (!e.shiftKey && document.activeElement === last) first.focus()
    else return
    e.preventDefault()
  }
  return createPortal(
    <div className="dark fixed inset-0 z-50 font-brand text-foreground">
      <button type="button" tabIndex={-1} aria-label="Close wallets" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label="Wallets in your book"
        onKeyDown={onKeyDown}
        className="absolute inset-x-0 bottom-0 flex max-h-[90svh] animate-sheet-in flex-col overflow-hidden rounded-t-2xl border border-b-0 border-[#18253A] bg-[#111B2B]"
        data-testid="wallets-sheet"
      >
        <span className="mx-auto mt-2 block h-1 w-10 shrink-0 rounded-full bg-[#8B99AE]/40" aria-hidden="true" data-testid="sheet-handle" />
        {children}
      </div>
    </div>,
    document.body,
  )
}

export function WalletSwitcher({ rows, counted, demo, open, onOpenChange, focusAdd, form, onToggle, onRename, onRemove, onRetry }: Props) {
  const wide = useIsWide()
  const label = demo ? "Demo wallet" : `${rows.length} ${rows.length === 1 ? "wallet" : "wallets"} · ${counted} counted`
  const trigger = (
    <button
      type="button"
      aria-expanded={open}
      aria-haspopup="dialog"
      onClick={wide ? undefined : () => onOpenChange(!open)}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#18253A] px-3 text-sm text-muted-foreground outline-none hover:bg-[#18253A] hover:text-foreground focus-visible:ring-2 focus-visible:ring-[#6E8BFF]"
      data-testid="wallets-toggle"
    >
      <Wallet className="size-3.5" aria-hidden="true" />
      {label}
      <ChevronDown className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
    </button>
  )
  const body = (
    <>
      <div className="shrink-0 px-4 pt-3 pb-2">
        <h2 className="text-sm font-medium">Wallets in your book</h2>
        <p className="text-xs text-[#8B99AE]">Tick to count in totals</p>
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2" aria-label="Watchlist" data-testid="wallets-list">
        {rows.map((r) => (
          <Row
            key={r.address}
            row={r}
            onToggle={() => onToggle(r.address, !r.included)}
            onRename={(l) => onRename(r.address, l)}
            onRemove={() => onRemove(r.address)}
            onRetry={() => onRetry(r.address)}
          />
        ))}
      </ul>
      <div className="sticky bottom-0 shrink-0 border-t border-[#18253A] bg-[#111B2B] p-3">{form}</div>
    </>
  )
  if (!wide)
    return (
      <>
        {trigger}
        {open && <Sheet focusAdd={focusAdd} onClose={() => onOpenChange(false)}>{body}</Sheet>}
      </>
    )
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={8}
          collisionPadding={16}
          aria-label="Wallets in your book"
          // Escape in the rename box cancels the rename only.
          onEscapeKeyDown={(e) => document.activeElement?.matches("[data-testid='rename-input']") && e.preventDefault()}
          onOpenAutoFocus={(e) => {
            if (!focusAdd) return
            e.preventDefault()
            document.querySelector<HTMLElement>("[data-testid='wallets-popover'] input[aria-label='Wallet address']")?.focus()
          }}
          className="dark z-50 flex max-h-[min(70svh,560px)] w-[420px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#18253A] bg-[#111B2B] font-brand text-foreground shadow-[0_16px_48px_rgb(0_0_0/0.45)] outline-none"
          data-testid="wallets-popover"
        >
          {body}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
