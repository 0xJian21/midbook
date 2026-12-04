// x402 Payment Required challenge (HTTP 402). Midbook does not settle payments: no wallet, no
// facilitator, no payee, no API key. `accepts` is empty on purpose so this cannot be paid.

export const X402_VERSION = 2
export const X402_PATH = "/api/x402/summary"
export const PAYMENT_REQUIRED_HEADER = "PAYMENT-REQUIRED"

export type PaymentRequired = {
  x402Version: number
  error: string
  resource: { url: string; description: string; mimeType: string; serviceName: string }
  accepts: []
}

export const NO_SETTLEMENT =
  "PAYMENT-SIGNATURE header is required, but Midbook does not settle x402 payments. No wallet, facilitator, payee or API key is configured; accepts is empty on purpose."

export function paymentRequired(resourceUrl: string): PaymentRequired {
  return {
    x402Version: X402_VERSION,
    error: NO_SETTLEMENT,
    resource: {
      url: resourceUrl,
      description: "Midbook group summary behind an x402 payment-required gate. Settlement is not implemented.",
      mimeType: "application/json",
      serviceName: "Midbook",
    },
    accepts: [],
  }
}

// Canonical HTTP location for the PaymentRequired object (x402 HTTP transport v2): base64 in this header.
export function paymentRequiredHeader(body: PaymentRequired): string {
  return Buffer.from(JSON.stringify(body), "utf8").toString("base64")
}
