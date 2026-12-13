import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"
import { AgentChip } from "@/AgentChip"
import { Link, Outlet, useLocation, useNavigate } from "react-router"
import { Blocks, Check, Droplets, Layers, Menu, Newspaper, PanelLeftClose, PanelLeftOpen, PieChart, Pencil, Plus, Settings, Trash2, X } from "lucide-react"
import { SignalsPanel } from "@/SignalsPanel"
import { useSignalDrop } from "@/useSignals"
import { WalletButton } from "@/WalletButton"
import { SECTIONS } from "@/SettingsModal"
import { DropdownMenu } from "radix-ui"
import Logo from "@/Logo"
import { warmDemoWallet } from "@/lib/historyCache"
import { loadFeed } from "@/lib/signals/feed"
import { warmAaveRates } from "@/lib/marginLoop"
import { deleteStored, getSessions, renameStored, subscribeSessions, type Session } from "@/lib/chatStore"

// What the portfolio page needs to carry the Signals pill in its own header row.
export type SignalsContext = { signalsOpen: boolean; openSignals: () => void }

const NAV = [
  { to: "/app/portfolio", label: "Portfolio", icon: PieChart },
  { to: "/app/lp", label: "LP and margin", icon: Droplets },
  { to: "/app/settings?s=strategies", label: "Strategies", icon: Layers },
  { to: "/app/settings?s=plugins", label: "Plugins", icon: Blocks },
]

const COLLAPSED_KEY = "midbook.sidebar.collapsed"
const SIGNALS_W_KEY = "midbook.signals.width"
const SIGNALS_MIN = 280
const SIGNALS_MAX = 640
const clampWidth = (w: number) => Math.round(Math.min(SIGNALS_MAX, Math.max(SIGNALS_MIN, w)))
const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1"
  } catch {
    return false
  }
}

const ITEM =
  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-raised/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-raised aria-[current=page]:text-foreground"

// The console shell: a Claude-desktop-like sidebar (New chat, chat history, nav, Settings, wallet) beside the
// routed page. From md it collapses to icons (remembered); below md it is a drawer behind the menu button.
export function ConsoleLayout() {
  const location = useLocation()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1")
      } catch {
        // Not remembered; the toggle still works for this visit.
      }
      return !c
    })
  // The drawer is open for the location it was opened at, so any navigation closes it.
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === location.key
  const setOpen = (o: boolean) => setOpenAt(o ? location.key : null)
  const [signals, setSignals] = useState(false)
  // From lg the panel sits beside the page: drag its left edge (or use the arrow keys) to widen it; remembered.
  const [signalsWidth, setSignalsWidth] = useState(() => clampWidth(Number(localStorage.getItem(SIGNALS_W_KEY)) || 320))
  const resizeSignals = (w: number) => {
    const next = clampWidth(w)
    setSignalsWidth(next)
    localStorage.setItem(SIGNALS_W_KEY, String(next))
  }
  // Pointer capture keeps every move on the handle, so a drag that wanders over the draggable signal cards is
  // never taken over by a native card drag.
  const startResize = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => resizeSignals(window.innerWidth - ev.clientX)
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
      document.body.style.userSelect = ""
    }
    document.body.style.userSelect = "none"
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
  }

  // Signals drop into the chat pages; the portfolio map takes its own drops.
  const chatRoute = location.pathname === "/app" || location.pathname === "/app/" || location.pathname.startsWith("/app/c/")
  // The portfolio page carries its own in-flow Signals pill in its header row; every other page floats one.
  const portfolioRoute = location.pathname.startsWith("/app/portfolio")
  const drop = useSignalDrop()
  useEffect(() => {
    warmDemoWallet()
    warmAaveRates()
    loadFeed().catch(() => {})
  }, [])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenAt(null)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  return (
    <div className="dark flex min-h-svh bg-background font-brand text-foreground">
      <div className="hidden shrink-0 border-r border-raised/70 bg-panel/40 md:block">
        <aside
          className={`sticky top-0 flex h-svh transition-[width] duration-200 ${collapsed ? "w-16" : "w-64"}`}
          aria-label="Sidebar"
          data-collapsed={collapsed}
          data-testid="sidebar"
        >
          <SidebarContent collapsed={collapsed} onToggle={toggle} />
        </aside>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/60 animate-in fade-in"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-72 border-r border-raised bg-panel shadow-2xl animate-in slide-in-from-left" data-testid="drawer">
            <SidebarContent onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
      <div className="relative flex min-w-0 flex-1 flex-col" {...(chatRoute ? drop.props : {})} data-testid="chat-drop">
        {chatRoute && drop.over && (
          <div className="pointer-events-none absolute inset-3 z-40 grid place-items-center rounded-2xl border-2 border-dashed border-accent/70 bg-accent/5 text-sm font-medium text-accent">
            Drop to add to this chat
          </div>
        )}
        {chatRoute && drop.status && (
          <p role="status" className="pointer-events-none fixed bottom-28 left-1/2 z-40 -translate-x-1/2 rounded-full border border-raised bg-panel/95 px-3 py-1.5 text-xs text-muted-foreground shadow-lg" data-testid="drop-status">
            {drop.status}
          </p>
        )}
        {!signals && !portfolioRoute && (
          <button
            type="button"
            onClick={() => setSignals(true)}
            aria-label="Open signals: News and Polymarket"
            aria-expanded={signals}
            className="fixed top-3 right-3 z-30 hidden items-center gap-1.5 rounded-full border border-raised bg-panel/80 px-3 py-1.5 text-sm text-muted-foreground shadow-lg backdrop-blur outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
            data-testid="signals-toggle"
          >
            <Newspaper className="size-4 text-accent" aria-hidden="true" />
            Signals
          </button>
        )}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-raised/70 bg-background/85 px-3 backdrop-blur md:hidden">
          <button
            type="button"
            aria-label="Open menu"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-raised hover:text-foreground"
          >
            <Menu className="size-5" aria-hidden="true" />
          </button>
          <Link to="/" aria-label="Midbook home" className="rounded-sm px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Logo />
          </Link>
          <button
            type="button"
            aria-label="Open signals: News and Polymarket"
            onClick={() => setSignals(true)}
            className="ml-auto grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-raised hover:text-foreground"
            data-testid="signals-toggle-mobile"
          >
            <Newspaper className="size-5" aria-hidden="true" />
          </button>
          <Link
            to="/app"
            aria-label="New chat"
            className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-raised hover:text-foreground"
          >
            <Plus className="size-5" aria-hidden="true" />
          </Link>
        </header>
        <Outlet context={{ signalsOpen: signals, openSignals: () => setSignals(true) } satisfies SignalsContext} />
      </div>
      {signals && (
        <aside
          aria-label="Signals"
          style={{ "--signals-w": `${signalsWidth}px` } as CSSProperties}
          className="fixed inset-y-0 right-0 z-50 w-[min(22rem,90vw)] border-l border-raised bg-panel shadow-2xl animate-in slide-in-from-right lg:sticky lg:top-0 lg:z-auto lg:h-svh lg:w-(--signals-w) lg:shrink-0 lg:bg-panel/40 lg:shadow-none"
          data-testid="signals-aside"
        >
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize signals"
            aria-valuenow={signalsWidth}
            aria-valuemin={SIGNALS_MIN}
            aria-valuemax={SIGNALS_MAX}
            tabIndex={0}
            onPointerDown={startResize}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") resizeSignals(signalsWidth + 24)
              if (e.key === "ArrowRight") resizeSignals(signalsWidth - 24)
            }}
            draggable={false}
            className="group absolute inset-y-0 -left-2 z-20 hidden w-4 cursor-col-resize touch-none outline-none lg:block"
            data-testid="signals-resize"
          >
            <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-transparent transition-colors group-hover:bg-accent/60 group-focus-visible:bg-accent" />
            <span className="absolute top-1/2 left-1/2 h-10 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-raised group-hover:bg-accent" aria-hidden="true" />
          </div>
          <SignalsPanel onClose={() => setSignals(false)} />
        </aside>
      )}
    </div>
  )
}

function SidebarContent({ onClose, collapsed = false, onToggle }: { onClose?: () => void; collapsed?: boolean; onToggle?: () => void }) {
  const item = `${ITEM} ${collapsed ? "justify-center px-0" : ""}`
  const location = useLocation()
  const here = (to: string) => {
    const [path, query] = to.split("?")
    if (location.pathname !== path) return false
    return !query || new URLSearchParams(location.search).get("s") === new URLSearchParams(query).get("s")
  }
  return (
    <div className={`flex min-h-0 w-full flex-col gap-3 ${collapsed ? "items-stretch p-2" : "p-3"}`}>
      <div className={`flex items-center pt-1.5 ${collapsed ? "flex-col gap-2" : "justify-between px-1.5"}`}>
        <Link to="/" aria-label="Midbook home" className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo markOnly={collapsed} />
        </Link>
        {onToggle && (
          <button
            type="button"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={onToggle}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            data-testid="sidebar-toggle"
          >
            {collapsed ? <PanelLeftOpen className="size-4" aria-hidden="true" /> : <PanelLeftClose className="size-4" aria-hidden="true" />}
          </button>
        )}
        {onClose && (
          <button
            type="button"
            aria-label="Close menu"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-raised hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <AgentChip collapsed={collapsed} />
      <Link
        to="/app"
        aria-label={collapsed ? "New chat" : undefined}
        title={collapsed ? "New chat" : undefined}
        className={`mt-2 flex items-center gap-2.5 rounded-lg border border-raised bg-raised/40 py-2 text-sm font-medium outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring ${
          collapsed ? "justify-center" : "px-2.5"
        }`}
        data-testid="new-chat"
      >
        <Plus className="size-4 text-accent" aria-hidden="true" />
        {!collapsed && "New chat"}
      </Link>
      {collapsed ? <div className="flex-1" /> : <History />}
      <nav aria-label="Console" className="flex flex-col gap-0.5 border-t border-raised/70 pt-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={item}
            // Strategies and Plugins are both /app/settings: only the one whose section is open is current.
            aria-current={here(to) ? "page" : undefined}
            aria-label={collapsed ? label : undefined}
            title={collapsed ? label : undefined}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {!collapsed && label}
          </Link>
        ))}
      </nav>
      <div className="flex flex-col gap-2 border-t border-raised/70 pt-3">
        <AccountMenu collapsed={collapsed} itemClass={item} />
        <WalletButton collapsed={collapsed} />
      </div>
    </div>
  )
}

function History() {
  const sessions = useSyncExternalStore(subscribeSessions, getSessions)
  return (
    <section aria-labelledby="history-heading" className="-mx-1 flex min-h-0 flex-1 flex-col">
      <h2 id="history-heading" className="px-3.5 pt-2 pb-1.5 text-[11px] font-medium tracking-wider text-subtle uppercase">
        Chats
      </h2>
      {sessions.length === 0 ? (
        <p className="px-3.5 text-sm text-subtle">No chats yet.</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-1" aria-label="Chat history" data-testid="chat-history">
          {sessions.map((s) => (
            <HistoryItem key={s.id} s={s} />
          ))}
        </ul>
      )}
    </section>
  )
}

function HistoryItem({ s }: { s: Session }) {
  const id = useLocation().pathname.match(/^\/app\/c\/([^/]+)/)?.[1]
  const navigate = useNavigate()
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view")
  const [name, setName] = useState(s.title)
  const input = useRef<HTMLInputElement>(null)
  const active = id === s.id
  useEffect(() => {
    if (mode === "rename") input.current?.select()
  }, [mode])

  function save() {
    renameStored(s.id, name)
    setMode("view")
  }

  function remove() {
    deleteStored(s.id)
    if (active) navigate("/app")
  }

  if (mode === "rename") {
    return (
      <li>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
          className="flex items-center gap-1 rounded-lg bg-raised px-1.5 py-1"
        >
          <input
            ref={input}
            aria-label="Chat name"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setName(s.title)
                setMode("view")
              }
            }}
            className="min-w-0 flex-1 rounded bg-background px-1.5 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <IconButton label="Save name" type="submit">
            <Check />
          </IconButton>
        </form>
      </li>
    )
  }

  return (
    <li className="group relative" data-testid="history-item">
      <Link
        to={`/app/c/${s.id}`}
        aria-current={active ? "page" : undefined}
        className={`block truncate rounded-lg py-2 pr-16 pl-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
          active ? "bg-raised text-foreground" : "text-muted-foreground hover:bg-raised/60 hover:text-foreground"
        }`}
        title={s.title}
      >
        {s.title}
      </Link>
      {mode === "delete" ? (
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5 rounded-lg bg-raised pl-2 text-xs">
          <span className="text-muted-foreground">Delete?</span>
          <IconButton label={`Confirm delete ${s.title}`} onClick={remove} danger>
            <Check />
          </IconButton>
          <IconButton label="Cancel delete" onClick={() => setMode("view")}>
            <X />
          </IconButton>
        </div>
      ) : (
        <div className="absolute inset-y-0 right-1 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 max-md:opacity-100">
          <IconButton
            label={`Rename ${s.title}`}
            onClick={() => {
              setName(s.title)
              setMode("rename")
            }}
          >
            <Pencil />
          </IconButton>
          <IconButton label={`Delete ${s.title}`} onClick={() => setMode("delete")}>
            <Trash2 />
          </IconButton>
        </div>
      )}
    </li>
  )
}

function IconButton({
  label,
  children,
  onClick,
  type = "button",
  danger = false,
}: {
  label: string
  children: ReactNode
  onClick?: () => void
  type?: "button" | "submit"
  danger?: boolean
}) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-7 place-items-center rounded-md outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5 ${
        danger ? "text-status-breached" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  )
}

// The sidebar's bottom account menu: each item opens that section of the Settings modal.
function AccountMenu({ collapsed, itemClass }: { collapsed: boolean; itemClass: string }) {
  const navigate = useNavigate()
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className={`${itemClass} w-full text-left`}
        aria-label={collapsed ? "Settings and account" : undefined}
        title={collapsed ? "Settings and account" : undefined}
        data-testid="account-menu"
      >
        <Settings className="size-4 shrink-0" aria-hidden="true" />
        {!collapsed && "Settings and account"}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          align="start"
          sideOffset={6}
          className="dark z-50 min-w-52 rounded-xl border border-border bg-card p-1 font-brand text-foreground shadow-2xl shadow-black/50"
        >
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <DropdownMenu.Item
              key={id}
              onSelect={() => navigate(`/app/settings?s=${id}`)}
              data-testid={`account-menu-${id}`}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground outline-none data-[highlighted]:bg-raised data-[highlighted]:text-foreground"
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
