import { meta } from "./portfolio"

// Every history fixture is relative to this fixed instant (the spec pins the clock and UTC), so dates and
// figures are the same on any machine. Dec 28 is two days before it.
export const NOW = "2026-12-30T12:00:00Z"
const DAY = 86_400_000
const at = (daysAgo: number, hour = 12) => Date.parse("2026-12-30T00:00:00Z") - daysAgo * DAY + hour * 3_600_000

export const ONE = "0x1111111111111111111111111111111111111111"
export const TWO = "0x2222222222222222222222222222222222222222"

const funding = (time: number, coin: string, usdc: string, i: number) => ({
  time,
  hash: `0x${i}`,
  delta: { type: "funding", coin, usdc, szi: "-1", fundingRate: "0.0001" },
})
const fill = (time: number, coin: string, fee: string) => ({ time, coin, fee, feeToken: "USDC", px: "1", sz: "1" })

// ONE: +$2.00 funding on days 3..79 (77 days), and Dec 28 (day 2) is a bad day: funding −$12.10, fee $3.30.
//   7D  funding −4.10  fees 3.30  net −7.40      30D funding 41.90  fees 3.30  net 38.60
//   All funding 141.90 fees 3.30  net 138.60 (80 days, so the Daily view groups by week)
const oneFunding = [
  ...Array.from({ length: 77 }, (_, k) => funding(at(79 - k), "ETH", "2.0", k)),
  funding(at(2), "ETH", "-12.10", 900),
]
// TWO: +$50.00 funding on each of the last 10 days, one $20.00 fee on day 1.
//   30D funding 500.00 fees 20.00 net 480.00. Both ticked: funding 541.90 fees 23.30 net 518.60.
const twoFunding = Array.from({ length: 10 }, (_, k) => funding(at(k), "HYPE", "50.0", 1000 + k))

const account = (accountValue: string, coin: string, szi: string, value: string) => ({
  clearinghouseState: {
    marginSummary: { accountValue, totalMarginUsed: "100.00" },
    withdrawable: "50.00",
    assetPositions: [
      {
        type: "oneWay",
        position: { coin, szi, entryPx: "3000.0", positionValue: value, unrealizedPnl: "10.0", leverage: { type: "cross", value: 3 }, liquidationPx: null },
      },
    ],
  },
  spotClearinghouseState: { balances: [{ coin: "USDC", total: "10.0", hold: "0.0" }] },
})

export const defaults = { metaAndAssetCtxs: meta }

export const perUser = {
  [ONE]: {
    ...account("1000.00", "ETH", "-1", "3000.00"),
    userFunding: oneFunding,
    userFills: [fill(at(2), "ETH", "3.30")],
  },
  [TWO]: {
    ...account("20000.00", "HYPE", "-2", "60.00"),
    userFunding: twoFunding,
    userFills: [fill(at(1), "HYPE", "20.00")],
  },
}

export const noCapital = { ...perUser[ONE], ...account("0.00", "ETH", "-1", "3000.00") }
