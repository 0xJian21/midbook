import { useId } from "react"

// Half-dome mark (1.6:1) with two eyes and a level line, plus the wordmark.
// Decorative on its own: the wrapping link supplies the accessible name.
export default function Logo({ markOnly = false }: { markOnly?: boolean }) {
  const gradientId = useId()
  return (
    <span className="inline-flex items-center gap-2">
      <svg
        viewBox="0 0 56 40"
        className="h-5 w-auto"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#2DD4A7" />
            <stop offset="1" stopColor="#6E8BFF" />
          </linearGradient>
        </defs>
        <path
          d="M4 30C4 12 14 2 28 2s24 10 24 28q0 2-2 2H6q-2 0-2-2Z"
          fill={`url(#${gradientId})`}
        />
        <ellipse cx="21" cy="14.5" rx="2.6" ry="3.6" fill="#0B1020" />
        <ellipse cx="35" cy="14.5" rx="2.6" ry="3.6" fill="#0B1020" />
        <path
          d="M4 37H52M4 33.5v7M52 33.5v7"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity="0.6"
        />
      </svg>
      {!markOnly && <span
        className="text-xl leading-none tracking-tight"
        style={{ fontFamily: '"Inter", sans-serif', fontWeight: 700 }}
      >
        Midbook
      </span>}
    </span>
  )
}
