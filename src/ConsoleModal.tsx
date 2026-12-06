import { useEffect, type ReactNode } from "react"
import { ArrowLeft, X } from "lucide-react"
import { useNavigate } from "react-router"

// Settings as its own page in the console (v6): a list on the left, the picked section on the right, beside the
// sidebar. No popup over the chat and no backdrop. Below md it shows the list, then the section with a Back button.
// Close (or Escape) goes back to the chat.
export function ConsolePage({
  title,
  description,
  list,
  detail,
  showDetail,
  onBack,
  testId,
}: {
  title: string
  description: string
  list: ReactNode
  detail: ReactNode
  // Below md: whether the details replace the list.
  showDetail: boolean
  onBack: () => void
  testId: string
}) {
  const navigate = useNavigate()
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape inside a popover or menu closes that first.
      if (e.key === "Escape" && !document.querySelector("[data-radix-popper-content-wrapper], [role=dialog]")) navigate("/app")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [navigate])
  return (
    <main className="flex h-svh min-w-0 flex-1 flex-col" data-testid={testId} aria-labelledby={`${testId}-title`}>
      <div className="flex items-start justify-between gap-4 border-b border-raised px-5 py-4 md:px-6">
        <div className="min-w-0">
          <h1 id={`${testId}-title`} className="text-lg font-semibold">
            {title}
          </h1>
          <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate("/app")}
          aria-label="Close"
          className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:mr-28"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
      <div className="grid min-h-0 flex-1 md:grid-cols-[15rem_1fr]">
        <nav aria-label={`${title} list`} className={`min-h-0 overflow-y-auto border-raised p-2 md:block md:border-r ${showDetail ? "hidden" : "block"}`}>
          {list}
        </nav>
        <div className={`min-h-0 min-w-0 overflow-y-auto md:block ${showDetail ? "block" : "hidden"}`}>
          <button
            type="button"
            onClick={onBack}
            className="m-3 mb-0 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-muted-foreground hover:bg-raised hover:text-foreground md:hidden"
          >
            <ArrowLeft className="size-4" aria-hidden="true" /> Back
          </button>
          <div className="mx-auto max-w-4xl">{detail}</div>
        </div>
      </div>
    </main>
  )
}

export function ListItem({
  selected,
  onSelect,
  icon,
  label,
  trailing,
  testId,
}: {
  selected: boolean
  onSelect: () => void
  icon: ReactNode
  label: string
  trailing?: ReactNode
  testId?: string
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      data-testid={testId}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${
        selected ? "bg-raised text-foreground" : "text-muted-foreground hover:bg-raised/60 hover:text-foreground"
      }`}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {trailing}
    </button>
  )
}
