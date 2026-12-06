import { useEffect } from "react"
import { PrivyProvider, usePrivy } from "@privy-io/react-auth"
import { registerPrivy, setPrivySession } from "@/lib/wallet"

// Loaded only when the server reports a Privy app id (a public id, not a secret). Privy's modal does email and wallet
// login; this bridge copies the signed-in user into Midbook's own session (a user id, a wallet address, an email label)
// so chats are kept per user. No key ever passes through here.
function Sync() {
  const { ready, authenticated, user, login, logout } = usePrivy()
  // Registered once Privy is ready, so a click on Sign in opens its modal and nothing else.
  useEffect(() => {
    if (!ready) return
    registerPrivy({ login, logout })
    return () => registerPrivy(null)
  }, [ready, login, logout])
  useEffect(() => {
    if (!ready) return
    const address = user?.wallet?.address
    if (authenticated && user && address && /^0x[0-9a-fA-F]{40}$/.test(address)) {
      setPrivySession({ userId: `privy:${user.id}`, address: address as `0x${string}`, label: user.email?.address })
    } else if (!authenticated) setPrivySession(null)
  }, [ready, authenticated, user])
  return null
}

export default function PrivyBridge({ appId }: { appId: string }) {
  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ["email", "wallet"],
        appearance: { theme: "dark", accentColor: "#6E8BFF", logo: "/favicon.svg", landingHeader: "Sign in to Midbook" },
        embeddedWallets: { ethereum: { createOnLogin: "users-without-wallets" } },
      }}
    >
      <Sync />
    </PrivyProvider>
  )
}
