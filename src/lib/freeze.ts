// Browser side of the server-enforced M6 freeze. The server is the authority; this only reads and sets it.
// Fail closed: anything but a clear { frozen: false } from the server reads as frozen.
export type FreezeView = { frozen: boolean; updatedAt: string | null; known: boolean }

export const FREEZE_UNKNOWN: FreezeView = { frozen: true, updatedAt: null, known: false }

export function readFreeze(status: number, body: unknown): FreezeView {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>
  if (status !== 200 || b.ok !== true || typeof b.frozen !== "boolean") return FREEZE_UNKNOWN
  return { frozen: b.frozen, updatedAt: typeof b.updatedAt === "string" ? b.updatedAt : null, known: true }
}

// A refused unfreeze: the server is still frozen. Any other failure is not a refusal and reads as unknown.
export type FreezeRefusal = "unfreeze_disabled" | "unauthorized"

export function readRefusal(status: number, body: unknown): FreezeRefusal | null {
  const error = typeof body === "object" && body !== null ? (body as Record<string, unknown>).error : undefined
  return status === 403 && (error === "unfreeze_disabled" || error === "unauthorized") ? error : null
}

async function call(init?: RequestInit): Promise<{ view: FreezeView; refusal: FreezeRefusal | null }> {
  try {
    const res = await fetch("/api/freeze", init)
    const body = await res.json().catch(() => null)
    return { view: readFreeze(res.status, body), refusal: readRefusal(res.status, body) }
  } catch {
    return { view: FREEZE_UNKNOWN, refusal: null }
  }
}

export const fetchFreeze = async () => (await call()).view

// The admin token is only ever sent as a header on an unfreeze; the caller never stores it.
export const postFreeze = (frozen: boolean, adminToken?: string) =>
  call({
    method: "POST",
    headers: { "content-type": "application/json", ...(adminToken ? { "x-midbook-freeze-token": adminToken } : {}) },
    body: JSON.stringify({ frozen }),
  })
