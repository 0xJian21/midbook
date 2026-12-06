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
  if (!provider) throw new WalletError("No browser wallet found. Install MetaMask or another wallet to sign in.")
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

// Privy (when PRIVY_APP_ID is set): its modal handles email and wallet login; the bridge hands the result here.
type PrivyHooks = { login: () => void; logout: () => Promise<void> }
let privy: PrivyHooks | null = null
const privyListeners = new Set<() => void>()
export const registerPrivy = (hooks: PrivyHooks | null) => {
  privy = hooks
  if (hooks) auth = "ready"
  privyListeners.forEach((l) => l())
}
export const hasPrivy = () => privy !== null
export const subscribePrivy = (l: () => void) => {
  privyListeners.add(l)
  return () => void privyListeners.delete(l)
}
export function setPrivySession(s: { userId: string; address: `0x${string}`; label?: string } | null) {
  const now = getWallet()
  if (s === null) return void (now?.userId ? set(null) : undefined)
  if (now?.userId === s.userId && now.address === s.address) return
  set({ address: getAddress(s.address), signedAt: Date.now(), userId: s.userId, ...(s.label ? { label: s.label } : {}) })
}

// Whether sign-in can start: "checking" until /api/config answers, "loading" while Privy loads, then "ready".
// Sign-in buttons wait on this (disabled, with a spinner), so an early click never falls back to the browser wallet.
export type AuthState = "checking" | "loading" | "ready"
let auth: AuthState = "checking"
export const getAuthState = () => auth
export const subscribeAuth = subscribePrivy
export function setAuthState(next: AuthState) {
  auth = next
  privyListeners.forEach((l) => l())
}

function whenReady(ms: number): Promise<void> {
  if (auth === "ready") return Promise.resolve()
  return new Promise((resolve, reject) => {
    const stop = subscribeAuth(() => {
      if (auth !== "ready") return
      clearTimeout(t)
      stop()
      resolve()
    })
    const t = setTimeout(() => {
      stop()
      reject(new WalletError("Sign-in is still loading. Try again in a moment."))
    }, ms)
  })
}

// Sign in with Privy when it is configured, else with the browser wallet.
export async function logIn(): Promise<void> {
  await whenReady(20_000)
  if (privy) return privy.login()
  await signIn()
}

export function signOut() {
  if (getWallet()?.userId && privy) void privy.logout()
  set(null)
}
