import { dash, UNAVAILABLE_TIP } from "@/lib/format"

// A '—' for a figure the source does not have. Never a $0: it explains itself on hover and to screen readers.
export function Unavailable({ what, tip = UNAVAILABLE_TIP, testId }: { what: string; tip?: string; testId?: string }) {
  return (
    <span title={tip} aria-label={`${what} unavailable. ${tip}`} data-testid={testId} className="cursor-help">
      {dash}
    </span>
  )
}
