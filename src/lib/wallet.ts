// Wallet sign-in (browser only): an injected wallet (MetaMask, Rabby…) signs a one-off nonce message, the browser
// checks the signature, and the address becomes the session. Nothing leaves the browser; no key is ever seen.
import { getAddress, recoverMessageAddress, stringToHex, type EIP1193Provider } from "viem"
import { reloadSessions } from "./chatStore"
import { readWalletSession, signInMessage, WALLET_KEY, type WalletSession } from "./walletSession"

declare global {
  interface Window {
    ethereum?: EIP1193Provider
  }
}

export class WalletError extends Error {}

let current: WalletSession | null | undefined
const listeners = new Set<() => void>()

export const getWallet = () => (current === undefined ? (current = readWalletSession()) : current)
export const subscribeWallet = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

function set(next: WalletSession | null) {
  current = next
  if (next) localStorage.setItem(WALLET_KEY, JSON.stringify(next))
  else localStorage.removeItem(WALLET_KEY)
  reloadSessions()
  listeners.forEach((l) => l())
}

export const hasInjectedWallet = () => typeof window !== "undefined" && window.ethereum !== undefined

function nonce(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")
}

export async function signIn(): Promise<WalletSession> {
  const provider = window.ethereum
  if (!provider) throw new WalletError("No browser wallet found. Install MetaMask or another wallet, or keep using demo mode.")
  // Plain EIP-1193 calls: the browser bundle carries no wallet-client or signer code (the bundle guard test checks).
  const [first] = (await provider.request({ method: "eth_requestAccounts" })) as string[]
  if (!first) throw new WalletError("The wallet shared no account.")
  const address = getAddress(first)
  const message = signInMessage(address, nonce(), new Date().toISOString(), window.location.origin)
  const signature = (await provider.request({ method: "personal_sign", params: [stringToHex(message), address] })) as `0x${string}`
  let signer: string
  try {
    signer = await recoverMessageAddress({ message, signature })
  } catch {
    throw new WalletError("The wallet sent an unreadable signature.")
  }
  if (signer !== address) throw new WalletError("The signature did not match that address.")
  const session = { address, signedAt: Date.now() }
  set(session)
  return session
}

export const signOut = () => set(null)
