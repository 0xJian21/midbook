// Browser side of the server-enforced M6 freeze. The server is the authority; this only reads and sets it.
// Fail closed: anything but a clear { frozen: false } from the server reads as frozen.
export type FreezeView = { frozen: boolean; updatedAt: string | null; known: boolean }

export const FREEZE_UNKNOWN: FreezeView = { frozen: true, updatedAt: null, known: false }

export function readFreeze(status: number, body: unknown): FreezeView {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>
  if (status !== 200 || b.ok !== true || typeof b.frozen !== "boolean") return FREEZE_UNKNOWN
  return { frozen: b.frozen, updatedAt: typeof b.updatedAt === "string" ? b.updatedAt : null, known: true }
}

async function call(init?: RequestInit): Promise<FreezeView> {
  try {
    const res = await fetch("/api/freeze", init)
    return readFreeze(res.status, await res.json().catch(() => null))
  } catch {
    return FREEZE_UNKNOWN
  }
}

export const fetchFreeze = () => call()

export const postFreeze = (frozen: boolean) =>
  call({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ frozen }) })
