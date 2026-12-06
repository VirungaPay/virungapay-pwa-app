/** Display helpers for curated experiences. Prices are USD minors; approx UGX uses a PLACEHOLDER rate. */

/** PLACEHOLDER USD/UGX for catalogue display before booking locks a rate. */
export const EXPERIENCE_DISPLAY_USD_UGX_RATE = 3700;

export function formatUsdMinor(cents: number) {
  const n = Number.isFinite(cents) ? cents : 0;
  return `$${(n / 100).toFixed(2)}`;
}

/** Convert USD minors → UGX majors (UGX has 0 fraction digits) at a decimal rate. */
export function usdMinorToUgx(usdMinor: number, rate = EXPERIENCE_DISPLAY_USD_UGX_RATE) {
  if (!Number.isFinite(usdMinor) || usdMinor <= 0 || rate <= 0) return 0;
  // 1 USD = rate UGX; usdMinor/100 * rate, half-up to integer UGX.
  return Math.round((usdMinor / 100) * rate);
}

export function formatUgxApproxFromUsd(usdMinor: number, rate = EXPERIENCE_DISPLAY_USD_UGX_RATE) {
  const ugx = usdMinorToUgx(usdMinor, rate);
  return `≈ UGX ${ugx.toLocaleString("en-UG")}`;
}

export function formatUgxMinor(minor: number) {
  return `UGX ${Math.trunc(minor).toLocaleString("en-UG")}`;
}

export function availableMinorFromBalance(balance: string): number {
  const n = Number(balance);
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n);
}

/** Estimate charged UGX for a USD price total at a known rate (same as backend ConvertMinor). */
export function estimateChargeUgx(priceTotalUsdMinor: number, rate: string | number) {
  const r = typeof rate === "string" ? Number(rate) : rate;
  if (!Number.isFinite(r) || r <= 0) return 0;
  return usdMinorToUgx(priceTotalUsdMinor, r);
}

export function newBookingIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `booking-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function policyPlain(policy: string): string {
  switch (policy) {
    case "flexible":
      return "Full refund until 48 hours before the start time. After that, no refund.";
    case "moderate":
      return "Full refund until 7 days before. After that, 50% refund until start. No refund after start.";
    case "strict":
      return "Full refund until 14 days before the start time. Inside 14 days, no refund.";
    default:
      return "See the operator for cancellation terms.";
  }
}

export function durationLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return h === 1 ? "1 hour" : `${h} hours`;
  return `${h}h ${m}m`;
}
