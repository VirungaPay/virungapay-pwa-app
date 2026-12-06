const storageKey = "virungapay.pwa.session";

export type PublicUser = {
  id: string;
  role: string;
  first_name: string;
  last_name: string;
  name: string;
  email: string;
  status: string;
};

export type Session = { token: string; user: PublicUser };

export type Wallet = { id: string; name?: string; username?: string; currency: string; balance: string; is_default: boolean };

export type WalletLookup = { username: string; name: string; currency: string; kind: string };

export type Company = {
  id: string;
  name: string;
  status: string;
  wallets: Wallet[];
};

export type Payment = {
  id: string;
  kind: string;
  direction: "in" | "out";
  amount: string;
  currency: string;
  invoice_number?: string;
  counterparty?: string;
  created_at: string;
};

export type Bureau = { id: string; name: string; status: string };

export type Tariff = { pair: string; customer_rate: string; quote_on: string };

export class ApiError extends Error {
  code: string;

  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

export function actionNotice(error: unknown) {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "insufficient_balance":
        return "This wallet does not have enough for that amount.";
      case "fee_too_large":
        return "The fee is larger than the amount.";
      case "fee_not_set":
        return "No fee has been set for this payment.";
      case "wallet_not_found":
        return "No wallet uses that username.";
      case "not_crew":
        return "Tips go to a guide or a driver.";
      case "not_operator":
        return "Payments for a service go to a tour operator.";
      case "unsupported_currency":
        return "This payment uses a UGX wallet.";
      case "not_ready":
        return "A wallet needed for this payment is not set up yet.";
      case "payee_not_payable":
        return "Only verified payees can be tipped.";
      case "tip_too_large":
        return "That tip is above the limit.";
      case "daily_tip_limit":
        return "Daily tip limit reached.";
      case "rate_limited":
        return "Too many lookup attempts. Try again shortly.";
      case "roundup_too_large":
        return "Round-up amount is above the configured cap.";
      case "project_not_active":
        return "Donations are only allowed to active projects.";
      case "slot_full":
        return "Not enough remaining seats on that slot.";
      case "experience_not_bookable":
        return "That experience is not available to book.";
      case "not_cancellable":
        return "Fulfilled bookings cannot be cancelled.";
      default:
        return error.message || "Something went wrong. Try again.";
    }
  }
  return error instanceof Error && error.message ? error.message : "Something went wrong. Try again.";
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(storageKey);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as Session;
    if (!session.token || !session.user?.role) return null;
    return session;
  } catch {
    return null;
  }
}

export function saveSession(session: Session) {
  window.localStorage.setItem(storageKey, JSON.stringify(session));
}

export function clearSession() {
  window.localStorage.removeItem(storageKey);
}

async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  if (token) headers.set("authorization", `Bearer ${token}`);
  const response = await fetch(path, { ...init, headers });
  if (response.ok) {
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }
  let message = "Something went wrong. Try again.";
  let code = "request_failed";
  try {
    const body = (await response.json()) as { error?: { message?: string; code?: string } };
    if (body.error?.message) message = body.error.message;
    if (body.error?.code) code = body.error.code;
  } catch {
    // keep the fallback
  }
  throw new ApiError(message, code);
}

function token() {
  return readSession()?.token;
}

export function registerTourist(input: { firstName: string; lastName: string; email: string }) {
  return request<{ user: PublicUser }>("/v1/auth/tourists", {
    method: "POST",
    body: JSON.stringify({
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
    }),
  });
}

export function requestLoginCode(email: string) {
  return request<{ message: string }>("/v1/auth/login-code", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function confirmLoginCode(email: string, code: string) {
  return request<Session>("/v1/auth/login-code/verify", {
    method: "POST",
    body: JSON.stringify({ email, code }),
  });
}

export function me() {
  return request<PublicUser>("/v1/me", {}, token());
}

export function myCompany() {
  return request<Company>("/v1/companies/mine", {}, token());
}

export function lookupWallet(username: string) {
  return request<WalletLookup>(`/v1/wallets/lookup?username=${encodeURIComponent(username)}`, {}, token());
}

export function myWallets() {
  return request<{ wallets: Wallet[] }>("/v1/wallets/mine", {}, token());
}

export function payments() {
  return request<{ payments: Payment[] }>("/v1/transactions", {}, token());
}

export type Trip = {
  id: string;
  title: string;
  business_name?: string;
  starts_on: string;
  ends_on: string;
  currency: string;
  amount_due: string;
  status: string;
};

export function myItineraries() {
  return request<{ itineraries: Trip[] }>("/v1/itineraries/mine", {}, token());
}

export async function downloadStatement(walletId: string, filename: string) {
  const response = await fetch(`/v1/wallets/${walletId}/statement?format=pdf`, {
    headers: { authorization: `Bearer ${token() ?? ""}` },
  });
  if (!response.ok) {
    let message = "The statement could not be generated.";
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      if (body.error?.message) message = body.error.message;
    } catch {
      // keep the fallback
    }
    throw new ApiError(message, "statement_failed");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function tariffs() {
  return request<{ tariffs: Tariff[] }>("/v1/tariff", {}, token());
}

export function bureaus() {
  return request<{ businesses: Bureau[] }>("/v1/bureaus", {}, token());
}

export function withdraw(input: { bureauId: string; currency: string; amount: string }) {
  return request<{ status: string }>(
    "/v1/withdrawals",
    {
      method: "POST",
      body: JSON.stringify({ bureau_id: input.bureauId, currency: input.currency, amount: input.amount }),
    },
    token(),
  );
}

export function moveWallets(input: { fromWalletId: string; toWalletId: string; amount: string }) {
  return request<{ status: string }>(
    "/v1/wallets/moves",
    {
      method: "POST",
      body: JSON.stringify({
        from_wallet_id: input.fromWalletId,
        to_wallet_id: input.toWalletId,
        amount: input.amount,
      }),
    },
    token(),
  );
}

export function topUpCard(input: { amount: string; last4: string }) {
  return request<{ status: string }>("/v1/wallets/topup", { method: "POST", body: JSON.stringify(input) }, token());
}

export function sendMobileMoney(input: { network: "airtel" | "mtn"; phone: string; amount: string }) {
  return request<{ status: string }>("/v1/mobile-money", { method: "POST", body: JSON.stringify(input) }, token());
}

export function sendToWallet(input: { username: string; amount: string }) {
  return request<{ status: string }>(
    "/v1/wallets/send",
    { method: "POST", body: JSON.stringify({ username: input.username, amount: input.amount }) },
    token(),
  );
}

export function sendTip(input: { username: string; amount: string; purpose: "tip" | "service" }) {
  return request<{ status: string }>("/v1/crew-tips", { method: "POST", body: JSON.stringify(input) }, token());
}

export type GuideEntry = {
  id: string;
  kind: string;
  code: string;
  label: string;
  region: string;
  currency: string;
  min_minor: number;
  suggested_minor: number;
  max_minor: number;
  unit: string;
  notes: string;
  source: string;
  reviewed_at?: string;
  version: number;
  is_current: boolean;
  suggested_usd_minor?: number;
};

export type PublicPayee = {
  display_name: string;
  role: string;
  photo_url: string;
  msisdn_last4: string;
  status: string;
  id?: string;
};

export type FairTip = {
  id: string;
  group_id?: string;
  payer_user_id: string;
  payee_id: string;
  amount_minor: number;
  currency: string;
  fee_minor: number;
  message: string;
  status: "pending" | "sent" | "failed" | "refunded";
  provider_ref?: string;
  created_at: string;
  updated_at: string;
};

export type TipPage = { items: FairTip[]; next_cursor?: string };

export async function fetchGuide(params: { region?: string; kind?: string } = {}) {
  const query = new URLSearchParams();
  if (params.region) query.set("region", params.region);
  if (params.kind) query.set("kind", params.kind);
  const path = `/v1/guide${query.toString() ? `?${query}` : ""}`;
  const headers = new Headers();
  const cachedEtag = typeof window !== "undefined" ? window.localStorage.getItem(`virungapay.guide.etag:${path}`) : null;
  if (cachedEtag) headers.set("if-none-match", cachedEtag);
  const response = await fetch(path, { headers });
  if (response.status === 304) {
    const cached = typeof window !== "undefined" ? window.localStorage.getItem(`virungapay.guide.body:${path}`) : null;
    if (cached) {
      return { items: (JSON.parse(cached) as { items: GuideEntry[] }).items, etag: cachedEtag ?? "", fromCache: true as const };
    }
  }
  if (!response.ok) {
    throw new ApiError("Could not load the price guide.", "guide_failed");
  }
  const etag = response.headers.get("etag") ?? "";
  const body = (await response.json()) as { items: GuideEntry[] };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(`virungapay.guide.body:${path}`, JSON.stringify(body));
    window.localStorage.setItem(`virungapay.guide.etag:${path}`, etag);
    window.localStorage.setItem("virungapay.guide.updated_at", new Date().toISOString());
  }
  return { items: body.items ?? [], etag, fromCache: false as const };
}

export function resolvePayee(tokenValue: string) {
  return request<PublicPayee>(`/v1/payees/resolve?token=${encodeURIComponent(tokenValue)}`);
}

export function createFairTip(
  input: { payee_id: string; amount_minor: number; currency?: string; message?: string },
  idempotencyKey: string,
) {
  return request<FairTip>(
    "/v1/tips",
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(input),
    },
    token(),
  );
}

export function splitFairTips(
  input: { items: { payee_id: string; amount_minor: number }[]; message?: string },
  idempotencyKey: string,
) {
  return request<{ items: FairTip[] }>(
    "/v1/tips/split",
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(input),
    },
    token(),
  );
}

export function listFairTips(params: { cursor?: string; limit?: number } = {}) {
  const query = new URLSearchParams();
  if (params.cursor) query.set("cursor", params.cursor);
  if (params.limit) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query}` : "";
  return request<TipPage>(`/v1/tips${suffix}`, {}, token());
}

export type ReceiptLine = {
  id: string;
  receipt_id?: string;
  recipient_type: string;
  recipient_ref?: string;
  label: string;
  category: string;
  amount_minor: number;
  currency: string;
  sort_order: number;
};

export type ImpactReceipt = {
  id: string;
  user_id: string;
  source_type: "tip" | "booking" | "donation";
  source_id: string;
  reference: string;
  currency: string;
  total_minor: number;
  issued_at: string;
  status: "issued" | "void";
  void_reason?: string;
  tax_note?: string;
  lines?: ReceiptLine[];
  created_at: string;
};

export type ReceiptPage = { items: ImpactReceipt[]; next_cursor?: string };

export type ImpactSummary = {
  currency: string;
  from?: string;
  to?: string;
  total_minor: number;
  by_category: Record<string, number>;
  by_recipient_type: Record<string, number>;
  local_people_paid: number;
  share_to_individuals_bps: number;
  project_names?: string[];
};

export type ImpactProjectUpdate = {
  id: string;
  project_id: string;
  title: string;
  body: string;
  published_at: string;
  created_at: string;
};

export type ImpactProject = {
  id: string;
  name: string;
  description: string;
  partner_org: string;
  region: string;
  status: string;
  image_url: string;
  updates?: ImpactProjectUpdate[];
  created_at: string;
  updated_at: string;
};

export type Donation = {
  id: string;
  user_id: string;
  project_id: string;
  amount_minor: number;
  currency: string;
  is_roundup: boolean;
  status: string;
  created_at: string;
  receipt?: ImpactReceipt;
};

export type ShareLink = {
  id: string;
  user_id: string;
  token: string;
  scope: string;
  expires_at: string;
  revoked_at?: string;
  created_at: string;
  url_path?: string;
};

export type PublicShare = {
  scope: string;
  currency: string;
  total_minor: number;
  by_category: Record<string, number>;
  by_recipient_type: Record<string, number>;
  local_people_paid: number;
  share_to_individuals_bps: number;
  project_names: string[];
  generated_at: string;
};

export function listReceipts(params: { cursor?: string; limit?: number } = {}) {
  const query = new URLSearchParams();
  if (params.cursor) query.set("cursor", params.cursor);
  if (params.limit) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query}` : "";
  return request<ReceiptPage>(`/v1/receipts${suffix}`, {}, token());
}

export function getReceipt(id: string) {
  return request<ImpactReceipt>(`/v1/receipts/${encodeURIComponent(id)}`, {}, token());
}

export function impactSummary(params: { from?: string; to?: string } = {}) {
  const query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  const suffix = query.toString() ? `?${query}` : "";
  return request<ImpactSummary>(`/v1/impact/summary${suffix}`, {}, token());
}

export function listImpactProjects() {
  return request<{ items: ImpactProject[] }>("/v1/impact/projects", {}, token());
}

export function createDonation(
  input: { project_id: string; amount_minor: number; currency?: string; is_roundup?: boolean },
  idempotencyKey: string,
) {
  return request<Donation>(
    "/v1/donations",
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(input),
    },
    token(),
  );
}

export function createImpactShare(input: { scope?: string; expires_in_hours?: number } = {}) {
  return request<ShareLink>("/v1/impact/share", { method: "POST", body: JSON.stringify(input) }, token());
}

export function revokeImpactShare(id: string) {
  return request<void>(`/v1/impact/share/${encodeURIComponent(id)}`, { method: "DELETE" }, token());
}

export function getPublicShare(shareToken: string) {
  return request<PublicShare>(`/v1/share/${encodeURIComponent(shareToken)}`);
}

/** Find a receipt for a tip/donation source, if issued yet. */
export async function findReceiptBySource(sourceType: "tip" | "donation" | "booking", sourceId: string) {
  const page = await listReceipts({ limit: 50 });
  return page.items.find((r) => r.source_type === sourceType && r.source_id === sourceId) ?? null;
}

export type ExperienceSupplier = {
  id: string;
  name: string;
  licence_number: string;
  contact_name: string;
  contact_email: string;
  payout_currency: string;
  status: string;
};

export type ExperienceSlot = {
  id: string;
  experience_id: string;
  starts_at: string;
  capacity: number;
  booked_count: number;
  remaining: number;
};

export type Experience = {
  id: string;
  supplier_id: string;
  title: string;
  slug: string;
  summary: string;
  description: string;
  region: string;
  category: string;
  duration_minutes: number;
  price_minor: number;
  price_currency: string;
  max_party_size: number;
  includes: string[];
  cancellation_policy: "flexible" | "moderate" | "strict" | string;
  status: string;
  commission_bps: number;
  media: string[];
  created_at: string;
  next_slots?: ExperienceSlot[];
  supplier?: ExperienceSupplier;
};

export type ExperienceList = {
  items: Experience[];
  total: number;
  page: number;
  page_size: number;
};

export type ExperienceBooking = {
  id: string;
  user_id: string;
  experience_id: string;
  slot_id: string;
  party_size: number;
  status: "confirmed" | "cancelled" | "fulfilled";
  reference: string;
  price_total_minor: number;
  price_currency: string;
  charged_minor: number;
  charged_currency: string;
  fx_rate: string;
  fx_rate_source: string;
  fx_locked_at?: string;
  commission_minor: number;
  supplier_payable_minor: number;
  refunded_minor: number;
  fx_risk_bearer: string;
  created_at: string;
  updated_at: string;
  experience?: Experience;
  slot?: ExperienceSlot;
};

export type CancelPreview = {
  booking_id: string;
  cancellation_policy: string;
  refundable_minor: number;
  refund_currency: string;
  refund_fraction_bps: number;
  hours_until_start: number;
  can_cancel: boolean;
  reason?: string;
};

export type ExperienceFilters = {
  region?: string;
  category?: string;
  date?: string;
  min_price?: number;
  max_price?: number;
  party_size?: number;
  page?: number;
  page_size?: number;
};

export function listExperiences(filters: ExperienceFilters = {}) {
  const query = new URLSearchParams();
  if (filters.region) query.set("region", filters.region);
  if (filters.category) query.set("category", filters.category);
  if (filters.date) query.set("date", filters.date);
  if (filters.min_price != null) query.set("min_price", String(filters.min_price));
  if (filters.max_price != null) query.set("max_price", String(filters.max_price));
  if (filters.party_size != null) query.set("party_size", String(filters.party_size));
  if (filters.page != null) query.set("page", String(filters.page));
  if (filters.page_size != null) query.set("page_size", String(filters.page_size));
  const suffix = query.toString() ? `?${query}` : "";
  return request<ExperienceList>(`/v1/experiences${suffix}`);
}

export function getExperience(slug: string) {
  return request<Experience>(`/v1/experiences/${encodeURIComponent(slug)}`);
}

export function createBooking(
  input: { experience_id: string; slot_id: string; party_size: number; currency?: string },
  idempotencyKey: string,
) {
  return request<ExperienceBooking>(
    "/v1/bookings",
    {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify(input),
    },
    token(),
  );
}

export function listBookings() {
  return request<{ items: ExperienceBooking[] }>("/v1/bookings", {}, token());
}

export function getBooking(id: string) {
  return request<ExperienceBooking>(`/v1/bookings/${encodeURIComponent(id)}`, {}, token());
}

export function cancelPreview(id: string) {
  return request<CancelPreview>(`/v1/bookings/${encodeURIComponent(id)}/cancel-preview`, {}, token());
}

export function cancelBooking(id: string) {
  return request<ExperienceBooking>(`/v1/bookings/${encodeURIComponent(id)}/cancel`, { method: "POST", body: "{}" }, token());
}

export function renameWallet(id: string, input: { name: string; username: string }) {
  return request<Wallet>(`/v1/wallets/${id}`, { method: "PATCH", body: JSON.stringify(input) }, token());
}

export function roleLabel(role: string) {
  switch (role) {
    case "operator_owner":
      return "Tour operator";
    case "guide":
      return "Guide";
    case "driver":
      return "Driver";
    case "tourist":
      return "Tourist";
    default:
      return role;
  }
}
