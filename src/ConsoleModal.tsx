import type { ReactNode } from "react"
import { Dialog } from "radix-ui"
import { ArrowLeft, X } from "lucide-react"
import { useNavigate } from "react-router"
import { ChatPage } from "@/Chat"

// A Claude-settings-style modal for a console route (/app/plugins, /app/strategies): a list on the left, the picked
// item's details on the right, over the chat home. Below md it shows the list, then the details with a Back button.
// Closing goes back to the chat.
export function ConsoleModal({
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
  return (
    <>
      <ChatPage />
      <Dialog.Root open onOpenChange={(o) => !o && navigate("/app")}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content
            data-testid={testId}
            className="dark fixed top-1/2 left-1/2 z-50 flex h-[min(760px,calc(100svh-1.5rem))] w-[calc(100vw-1.5rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-border bg-card font-brand text-foreground shadow-2xl shadow-black/60 outline-none data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95"
          >
            <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <Dialog.Title className="text-lg font-semibold">{title}</Dialog.Title>
                <Dialog.Description className="mt-0.5 text-sm text-muted-foreground">{description}</Dialog.Description>
              </div>
              <Dialog.Close
                aria-label="Close"
                className="grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground outline-none hover:bg-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </Dialog.Close>
            </div>
            <div className="grid min-h-0 flex-1 md:grid-cols-[17rem_1fr]">
              <nav aria-label={`${title} list`} className={`min-h-0 overflow-y-auto border-border p-2 md:block md:border-r ${showDetail ? "hidden" : "block"}`}>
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
                {detail}
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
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
