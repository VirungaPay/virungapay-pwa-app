/** Receipt line helpers mirroring backend ReconcileLines / BuildTipLines. */

export const ROUNDUP_MAX_MINOR = 2000; // PLACEHOLDER — match IMPACT_ROUNDUP_MAX_MINOR
export const ROUNDUP_DEFAULT_MINOR = 1000;

export type ReceiptLineLike = {
  amount_minor: number;
  recipient_type: string;
  label: string;
  category: string;
};

export function sumLinesMinor(lines: ReceiptLineLike[]): number {
  return lines.reduce((sum, line) => sum + (Number.isFinite(line.amount_minor) ? line.amount_minor : 0), 0);
}

export function linesMatchTotal(lines: ReceiptLineLike[], totalMinor: number): boolean {
  return sumLinesMinor(lines) === totalMinor;
}

/** Suggested round-up: tip total up to next 1_000 UGX, or default 1_000, capped. */
export function suggestedRoundupMinor(tipTotalMinor: number, cap = ROUNDUP_MAX_MINOR): number {
  if (tipTotalMinor <= 0) return Math.min(ROUNDUP_DEFAULT_MINOR, cap);
  const nextThousand = Math.ceil(tipTotalMinor / 1000) * 1000;
  const delta = nextThousand - tipTotalMinor;
  if (delta <= 0) return Math.min(ROUNDUP_DEFAULT_MINOR, cap);
  return Math.min(delta, cap);
}

export function formatImpactAmount(minor: number, currency = "UGX") {
  if (currency === "USD") {
    return `$${(minor / 100).toFixed(2)}`;
  }
  return `UGX ${Math.trunc(minor).toLocaleString("en-UG")}`;
}

export function categoryLabel(category: string, labels: Record<string, string>) {
  return labels[category] ?? category.replaceAll("_", " ");
}

export function recipientTypeLabel(type: string, labels: Record<string, string>) {
  return labels[type] ?? type.replaceAll("_", " ");
}

export function shareToIndividualsBps(individualsMinor: number, totalMinor: number): number {
  if (totalMinor <= 0) return 0;
  return Math.round((individualsMinor * 10000) / totalMinor);
}
