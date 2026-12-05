import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router"
import { Blocks, Check, Layers, Menu, PieChart, Pencil, Plus, Settings, Trash2, X } from "lucide-react"
import Logo from "@/Logo"
import { deleteStored, getSessions, renameStored, subscribeSessions, type Session } from "@/lib/chatStore"

const NAV = [
  { to: "/app/strategies", label: "Strategies", icon: Layers },
  { to: "/app/plugins", label: "Plugins", icon: Blocks },
  { to: "/app/portfolio", label: "Portfolio", icon: PieChart },
]

const ITEM =
  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-muted-foreground outline-none transition-colors hover:bg-raised/60 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-raised aria-[current=page]:text-foreground"

// The console shell: a Claude-desktop-like sidebar (New chat, chat history, nav, Settings) beside the
// routed page. Below md the sidebar is a drawer behind the menu button.
export function ConsoleLayout() {
  const location = useLocation()
  // The drawer is open for the location it was opened at, so any navigation closes it.
  const [openAt, setOpenAt] = useState<string | null>(null)
  const open = openAt === location.key
  const setOpen = (o: boolean) => setOpenAt(o ? location.key : null)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenAt(null)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  return (
    <div className="dark flex min-h-svh bg-background font-brand text-foreground">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 border-r border-raised/70 bg-panel/40 md:flex" aria-label="Sidebar">
        <SidebarContent />
      </aside>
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
      <div className="flex min-w-0 flex-1 flex-col">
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
          <Link
            to="/app"
            aria-label="New chat"
            className="ml-auto grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-raised hover:text-foreground"
          >
            <Plus className="size-5" aria-hidden="true" />
          </Link>
        </header>
        <Outlet />
      </div>
    </div>
  )
}

function SidebarContent({ onClose }: { onClose?: () => void }) {
  return (
    <div className="flex min-h-0 w-full flex-col gap-3 p-3">
      <div className="flex items-center justify-between px-1.5 pt-1.5">
        <Link to="/" aria-label="Midbook home" className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Logo />
        </Link>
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
      <Link
        to="/app"
        className="mt-2 flex items-center gap-2.5 rounded-lg border border-raised bg-raised/40 px-2.5 py-2 text-sm font-medium outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
        data-testid="new-chat"
      >
        <Plus className="size-4 text-accent" aria-hidden="true" />
        New chat
      </Link>
      <History />
      <nav aria-label="Console" className="flex flex-col gap-0.5 border-t border-raised/70 pt-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={ITEM}>
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
      <NavLink to="/app/settings" className={`${ITEM} border-t border-raised/70 pt-3`}>
        <Settings className="size-4" aria-hidden="true" />
        Settings and account
      </NavLink>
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
