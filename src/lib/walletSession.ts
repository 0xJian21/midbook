// Wallet sign-in, the stored part. A session is the address that signed the sign-in message in this browser,
// nothing more: no server account, no database, no key. Chats are kept per address under their own storage key.
export const WALLET_KEY = "midbook.wallet.v1"
export const CHATS_KEY = "midbook.chats.v1"

// userId: set for a Privy sign-in (email or wallet), "privy:<id>"; chats are kept under it. label: what the sidebar
// shows for that account (an email), never a raw address.
export type WalletSession = { address: `0x${string}`; signedAt: number; userId?: string; label?: string }

const ADDRESS = /^0x[0-9a-fA-F]{40}$/

export function parseWalletSession(raw: string | null): WalletSession | null {
  if (raw === null) return null
  try {
    const x: unknown = JSON.parse(raw)
    if (typeof x !== "object" || x === null) return null
    const { address, signedAt, userId, label } = x as Record<string, unknown>
    if (typeof address !== "string" || !ADDRESS.test(address) || typeof signedAt !== "number") return null
    return {
      address: address as `0x${string}`,
      signedAt,
      ...(typeof userId === "string" && /^privy:[\w:-]{1,100}$/.test(userId) ? { userId } : {}),
      ...(typeof label === "string" && label.length <= 120 ? { label } : {}),
    }
  } catch {
    return null
  }
}

// Demo mode (no wallet) keeps the original key, so chats saved before sign-in existed stay where they were.
export const chatsKeyFor = (address: string | null, userId?: string) =>
  userId ? `${CHATS_KEY}:${userId}` : address ? `${CHATS_KEY}:${address.toLowerCase()}` : CHATS_KEY

export function readWalletSession(): WalletSession | null {
  try {
    return parseWalletSession(localStorage.getItem(WALLET_KEY))
  } catch {
    return null
  }
}

// The message the wallet signs. Plain text, so the wallet shows exactly what is being agreed to.
export function signInMessage(address: string, nonce: string, issuedAt: string, origin: string): string {
  return [
    `${origin} wants you to sign in to Midbook with your wallet:`,
    address,
    "",
    "This only proves you control this address, to this browser. It sends no transaction, costs no gas and grants no permission to move funds.",
    "",
    `Nonce: ${nonce}`,
    `Issued at: ${issuedAt}`,
  ].join("\n")
}
