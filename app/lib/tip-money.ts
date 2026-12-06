/** Client-side tip fee estimate matching backend PLACEHOLDER defaults (flat + bps). */
export const TIP_FEE_FLAT_MINOR = 500;
export const TIP_FEE_BPS = 100;

export function feeMinor(amountMinor: number, flat = TIP_FEE_FLAT_MINOR, bps = TIP_FEE_BPS) {
  if (amountMinor < 0) amountMinor = 0;
  const percent = (amountMinor * bps) / 10000;
  return flat + Math.round(percent);
}

export function totalMinor(amountMinor: number, flat = TIP_FEE_FLAT_MINOR, bps = TIP_FEE_BPS) {
  return amountMinor + feeMinor(amountMinor, flat, bps);
}

export function formatUgx(minor: number) {
  return `UGX ${Math.trunc(minor).toLocaleString("en-UG")}`;
}

export function formatUsdApprox(cents: number) {
  return `≈ $${(cents / 100).toFixed(2)}`;
}

export function parseUgxInput(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function availableMinorFromBalance(balance: string): number {
  const n = Number(balance);
  if (!Number.isFinite(n)) return 0;
  return Math.trunc(n);
}

export function newIdempotencyKey() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `tip-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
