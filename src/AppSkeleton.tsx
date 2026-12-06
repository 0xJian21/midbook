// What /app shows while its bundle loads: the shell's outline in the console colours, never a blank page.
export function AppSkeleton() {
  return (
    <div className="dark flex min-h-svh bg-background" aria-busy="true" aria-label="Loading Midbook" data-testid="app-skeleton">
      <div className="hidden w-64 shrink-0 space-y-3 border-r border-raised/70 bg-panel/40 p-4 md:block">
        <div className="h-7 w-32 animate-pulse rounded-lg bg-raised/60" />
        <div className="h-9 animate-pulse rounded-lg bg-raised/40" />
        <div className="h-4 w-20 animate-pulse rounded bg-raised/30" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-end gap-4 p-6 pb-10">
        <div className="h-24 w-full max-w-2xl animate-pulse rounded-2xl bg-raised/30" />
        <div className="h-14 w-full max-w-2xl animate-pulse rounded-full bg-raised/40" />
      </div>
    </div>
  )
}
