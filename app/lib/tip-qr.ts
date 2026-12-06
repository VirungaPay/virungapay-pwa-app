/** Tip QR payloads: raw token, virungapay://tip/{token}, or …/tip/{token}. */
export function tipQrPayload(token: string) {
  return `virungapay://tip/${token}`;
}

export function tokenFromTipQr(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;
  const schemes = [/^virungapay:\/\/tip\/([^?\s#]+)/i, /^https?:\/\/[^/]+\/tip\/([^?\s#]+)/i];
  for (const pattern of schemes) {
    const match = text.match(pattern);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  if (/^[A-Za-z0-9_-]{8,}$/.test(text)) return text;
  return null;
}
