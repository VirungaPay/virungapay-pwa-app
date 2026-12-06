"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import QRCode from "qrcode";
import {
  actionNotice,
  cancelBooking,
  cancelPreview,
  createBooking,
  getExperience,
  listBookings,
  listExperiences,
  myWallets,
  topUpCard,
  type CancelPreview,
  type Experience,
  type ExperienceBooking,
  type ExperienceFilters,
  type ExperienceSlot,
} from "../lib/api";
import { cacheBookings, readCachedBookings, upsertCachedBooking } from "../lib/bookings-cache";
import {
  EXPERIENCE_DISPLAY_USD_UGX_RATE,
  availableMinorFromBalance,
  durationLabel,
  estimateChargeUgx,
  formatUgxApproxFromUsd,
  formatUgxMinor,
  formatUsdMinor,
  newBookingIdempotencyKey,
  policyPlain,
} from "../lib/experience-money";
import { experienceCopy, fill } from "../lib/i18n/en";

type Step =
  | { name: "list" }
  | { name: "detail"; slug: string }
  | { name: "checkout"; experience: Experience; slot: ExperienceSlot; partySize: number }
  | { name: "topup"; returnTo: Extract<Step, { name: "checkout" }> }
  | { name: "confirm"; booking: ExperienceBooking; experience: Experience; slot: ExperienceSlot }
  | { name: "trips" }
  | { name: "trip"; bookingId: string };

export function Experiences({ onBack, onWallet }: { onBack?: () => void; onWallet?: () => void }) {
  const [step, setStep] = useState<Step>({ name: "list" });

  if (step.name === "list") {
    return (
      <ListScreen
        onBack={onBack}
        onWallet={onWallet}
        onOpen={(slug) => setStep({ name: "detail", slug })}
        onTrips={() => setStep({ name: "trips" })}
      />
    );
  }
  if (step.name === "detail") {
    return (
      <DetailScreen
        slug={step.slug}
        onBack={() => setStep({ name: "list" })}
        onCheckout={(experience, slot, partySize) => setStep({ name: "checkout", experience, slot, partySize })}
      />
    );
  }
  if (step.name === "checkout") {
    return (
      <CheckoutScreen
        experience={step.experience}
        slot={step.slot}
        partySize={step.partySize}
        onBack={() => setStep({ name: "detail", slug: step.experience.slug })}
        onTopUp={() => setStep({ name: "topup", returnTo: step })}
        onBooked={(booking) => setStep({ name: "confirm", booking, experience: step.experience, slot: step.slot })}
      />
    );
  }
  if (step.name === "topup") {
    return (
      <InlineTopUp
        onDone={() => setStep(step.returnTo)}
        onBack={() => setStep(step.returnTo)}
      />
    );
  }
  if (step.name === "confirm") {
    return (
      <ConfirmScreen
        booking={step.booking}
        experience={step.experience}
        slot={step.slot}
        onTrips={() => setStep({ name: "trips" })}
        onDone={() => setStep({ name: "list" })}
      />
    );
  }
  if (step.name === "trips") {
    return (
      <TripsScreen
        onBack={() => setStep({ name: "list" })}
        onOpen={(bookingId) => setStep({ name: "trip", bookingId })}
      />
    );
  }
  return (
    <TripDetailScreen
      bookingId={step.bookingId}
      onBack={() => setStep({ name: "trips" })}
    />
  );
}

function Back({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} className="mb-3 text-sm font-bold uppercase tracking-wide text-[#1F4D3A]">
      ← {experienceCopy.back}
    </button>
  );
}

function OptionalBack({ onBack }: { onBack?: () => void }) {
  if (!onBack) return null;
  return <Back onBack={onBack} />;
}

function SkeletonCard() {
  return (
    <div className="animate-pulse border-2 border-[#1C2416] bg-white p-0 shadow-[4px_4px_0_#1F4D3A]" aria-hidden>
      <div className="h-36 bg-[#E8E2D6]" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-2/3 bg-[#E8E2D6]" />
        <div className="h-3 w-1/2 bg-[#E8E2D6]" />
        <div className="h-3 w-1/3 bg-[#E8E2D6]" />
      </div>
    </div>
  );
}

function ListScreen({
  onBack,
  onWallet,
  onOpen,
  onTrips,
}: {
  onBack?: () => void;
  onWallet?: () => void;
  onOpen: (slug: string) => void;
  onTrips: () => void;
}) {
  const [items, setItems] = useState<Experience[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<ExperienceFilters>({ page_size: 10 });
  const [draft, setDraft] = useState<ExperienceFilters>({ page_size: 10 });

  function load(nextPage: number, replace: boolean, f: ExperienceFilters) {
    setLoading(true);
    setError("");
    listExperiences({ ...f, page: nextPage, page_size: f.page_size ?? 10 })
      .then((res) => {
        setItems((prev) => (replace ? res.items : [...prev, ...res.items]));
        setTotal(res.total);
        setPage(res.page);
        setRegions((prev) => {
          const next = new Set(prev);
          for (const item of res.items) {
            if (item.region?.trim()) next.add(item.region.trim());
          }
          return [...next].sort((a, b) => a.localeCompare(b));
        });
      })
      .catch((err) => setError(actionNotice(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load(1, true, filters);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasMore = items.length < total;

  return (
    <div>
      <OptionalBack onBack={onBack} />
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1C2416]">{experienceCopy.experiences}</h1>
          <p className="mt-1 text-sm">{experienceCopy.experiencesBlurb}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          {onWallet ? (
            <button
              type="button"
              onClick={onWallet}
              className="border-2 border-[#1C2416] bg-white px-3 py-2 text-xs font-bold uppercase"
            >
              Wallet
            </button>
          ) : null}
          <button
            type="button"
            onClick={onTrips}
            className="border-2 border-[#1C2416] bg-white px-3 py-2 text-xs font-bold uppercase"
          >
            {experienceCopy.myTrips}
          </button>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => {
            setDraft(filters);
            setShowFilters(true);
          }}
          className="h-11 flex-1 border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
        >
          {experienceCopy.filters}
        </button>
      </div>

      {showFilters ? (
        <FilterSheet
          draft={draft}
          setDraft={setDraft}
          regions={regions}
          onClose={() => setShowFilters(false)}
          onApply={() => {
            const next = { ...draft, page_size: 10 };
            setFilters(next);
            setShowFilters(false);
            load(1, true, next);
          }}
          onClear={() => {
            const next = { page_size: 10 };
            setDraft(next);
            setFilters(next);
            setShowFilters(false);
            load(1, true, next);
          }}
        />
      ) : null}

      {error ? (
        <div className="mt-4 border-2 border-[#1C2416] bg-white p-4" role="alert">
          <p className="text-sm">{error}</p>
          <button
            type="button"
            className="mt-3 h-11 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase"
            onClick={() => load(1, true, filters)}
          >
            {experienceCopy.retry}
          </button>
        </div>
      ) : null}

      <ul className="mt-4 flex flex-col gap-3">
        {loading && items.length === 0
          ? [0, 1, 2].map((i) => (
              <li key={i}>
                <SkeletonCard />
              </li>
            ))
          : null}
        {!loading && !error && items.length === 0 ? (
          <li className="border-2 border-dashed border-[#1C2416] bg-white p-6 text-center text-sm">{experienceCopy.emptyList}</li>
        ) : null}
        {items.map((exp) => (
          <li key={exp.id}>
            <ExperienceCard experience={exp} onOpen={() => onOpen(exp.slug)} />
          </li>
        ))}
      </ul>

      {hasMore ? (
        <button
          type="button"
          disabled={loading}
          onClick={() => load(page + 1, false, filters)}
          className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase disabled:opacity-60"
        >
          {loading ? experienceCopy.loading : experienceCopy.loadMore}
        </button>
      ) : null}
    </div>
  );
}

function FilterSheet({
  draft,
  setDraft,
  regions,
  onClose,
  onApply,
  onClear,
}: {
  draft: ExperienceFilters;
  setDraft: (f: ExperienceFilters) => void;
  regions: string[];
  onClose: () => void;
  onApply: () => void;
  onClear: () => void;
}) {
  const regionOptions = [...new Set([...(draft.region ? [draft.region] : []), ...regions])].sort((a, b) =>
    a.localeCompare(b),
  );
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4" role="dialog" aria-modal aria-label={experienceCopy.filters}>
      <div className="w-full max-w-md border-2 border-[#1C2416] bg-[#F6F1E7] p-4 shadow-[4px_4px_0_#1F4D3A]">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{experienceCopy.filters}</h2>
          <button type="button" onClick={onClose} className="text-sm font-bold uppercase">
            {experienceCopy.back}
          </button>
        </div>
        <label className="mt-3 block text-sm font-bold" htmlFor="f-region">
          {experienceCopy.region}
        </label>
        <select
          id="f-region"
          value={draft.region ?? ""}
          onChange={(e) => setDraft({ ...draft, region: e.target.value || undefined })}
          className="mt-1 h-11 w-full border-2 border-[#1C2416] bg-white px-3"
        >
          <option value="">All regions</option>
          {regionOptions.map((region) => (
            <option key={region} value={region}>
              {region}
            </option>
          ))}
        </select>
        <label className="mt-3 block text-sm font-bold" htmlFor="f-category">
          {experienceCopy.category}
        </label>
        <input
          id="f-category"
          value={draft.category ?? ""}
          onChange={(e) => setDraft({ ...draft, category: e.target.value || undefined })}
          className="mt-1 h-11 w-full border-2 border-[#1C2416] bg-white px-3"
        />
        <label className="mt-3 block text-sm font-bold" htmlFor="f-date">
          {experienceCopy.date}
        </label>
        <input
          id="f-date"
          type="date"
          value={draft.date ?? ""}
          onChange={(e) => setDraft({ ...draft, date: e.target.value || undefined })}
          className="mt-1 h-11 w-full border-2 border-[#1C2416] bg-white px-3"
        />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-bold" htmlFor="f-min">
              Min USD ¢
            </label>
            <input
              id="f-min"
              inputMode="numeric"
              value={draft.min_price ?? ""}
              onChange={(e) => setDraft({ ...draft, min_price: e.target.value ? Number(e.target.value) : undefined })}
              className="mt-1 h-11 w-full border-2 border-[#1C2416] bg-white px-3 font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-bold" htmlFor="f-max">
              Max USD ¢
            </label>
            <input
              id="f-max"
              inputMode="numeric"
              value={draft.max_price ?? ""}
              onChange={(e) => setDraft({ ...draft, max_price: e.target.value ? Number(e.target.value) : undefined })}
              className="mt-1 h-11 w-full border-2 border-[#1C2416] bg-white px-3 font-mono"
            />
          </div>
        </div>
        <label className="mt-3 block text-sm font-bold" htmlFor="f-party">
          {experienceCopy.partySize}
        </label>
        <input
          id="f-party"
          inputMode="numeric"
          value={draft.party_size ?? ""}
          onChange={(e) => setDraft({ ...draft, party_size: e.target.value ? Number(e.target.value) : undefined })}
          className="mt-1 h-11 w-full border-2 border-[#1C2416] bg-white px-3 font-mono"
        />
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClear} className="h-12 flex-1 border-2 border-[#1C2416] bg-white text-sm font-bold uppercase">
            {experienceCopy.clearFilters}
          </button>
          <button type="button" onClick={onApply} className="h-12 flex-1 border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase">
            {experienceCopy.applyFilters}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ExperienceCard({ experience, onOpen }: { experience: Experience; onOpen: () => void }) {
  const photo = experience.media?.[0];
  const ugx = formatUgxApproxFromUsd(experience.price_minor);
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="experience-card"
      className="w-full border-2 border-[#1C2416] bg-white text-left shadow-[4px_4px_0_#1F4D3A]"
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" className="h-36 w-full object-cover" />
      ) : (
        <div className="flex h-36 flex-col items-center justify-center gap-1 bg-[#E8E2D6] px-3 text-center">
          <span className="text-3xl leading-none text-[#1F4D3A]" aria-hidden>
            ▢
          </span>
          <span className="text-sm font-bold text-[#1C2416]">Photo</span>
          <span className="text-xs text-[#1C2416]/70">Picture coming soon</span>
          {experience.region ? <span className="mt-1 text-xs font-bold text-[#1F4D3A]">{experience.region}</span> : null}
        </div>
      )}
      <div className="p-4">
        <p className="text-lg font-bold text-[#1C2416]">{experience.title}</p>
        <p className="mt-1 text-sm">
          {experience.region}
          {experience.region && experience.duration_minutes ? " · " : ""}
          {experience.duration_minutes ? durationLabel(experience.duration_minutes) : ""}
        </p>
        <p className="mt-2 font-mono text-sm font-bold" data-testid="experience-price">
          {fill(experienceCopy.fromPrice, { usd: formatUsdMinor(experience.price_minor) })}{" "}
          <span className="font-normal text-[#1C2416]/80">{fill(experienceCopy.approxUgx, { ugx })}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {experience.supplier?.name ? <span className="text-sm">{experience.supplier.name}</span> : null}
          {experience.supplier?.licence_number ? (
            <span className="border-2 border-[#1C2416] bg-[#E2B15A] px-2 py-0.5 text-[10px] font-bold uppercase">{experienceCopy.licensed}</span>
          ) : null}
        </div>
        <span className="mt-3 flex h-10 w-full items-center justify-center border-2 border-[#1C2416] bg-[#E2B15A] text-xs font-bold uppercase">
          View details
        </span>
      </div>
    </button>
  );
}

function DetailScreen({
  slug,
  onBack,
  onCheckout,
}: {
  slug: string;
  onBack: () => void;
  onCheckout: (experience: Experience, slot: ExperienceSlot, partySize: number) => void;
}) {
  const [exp, setExp] = useState<Experience | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [slotId, setSlotId] = useState("");
  const [party, setParty] = useState(1);

  useEffect(() => {
    setLoading(true);
    getExperience(slug)
      .then((res) => {
        setExp(res);
        const first = res.next_slots?.[0];
        if (first) setSlotId(first.id);
        setParty(1);
      })
      .catch((err) => setError(actionNotice(err)))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div>
        <Back onBack={onBack} />
        <SkeletonCard />
      </div>
    );
  }
  if (error || !exp) {
    return (
      <div>
        <Back onBack={onBack} />
        <p role="alert" className="text-sm">
          {error || experienceCopy.errorGeneric}
        </p>
        <button type="button" onClick={onBack} className="mt-3 h-11 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase">
          {experienceCopy.back}
        </button>
      </div>
    );
  }

  const slot = exp.next_slots?.find((s) => s.id === slotId);
  const totalUsd = exp.price_minor * party;
  const maxParty = Math.min(exp.max_party_size, slot?.remaining ?? exp.max_party_size);

  return (
    <div>
      <Back onBack={onBack} />
      <div className="flex gap-2 overflow-x-auto">
        {(exp.media?.length ? exp.media : [""]).map((url, i) =>
          url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={url + i} src={url} alt="" className="h-44 w-full min-w-full border-2 border-[#1C2416] object-cover" />
          ) : (
            <div
              key={i}
              className="flex h-44 w-full min-w-full flex-col items-center justify-center gap-1 border-2 border-[#1C2416] bg-[#E8E2D6] text-center"
            >
              <span className="text-3xl leading-none text-[#1F4D3A]" aria-hidden>
                ▢
              </span>
              <span className="text-sm font-bold text-[#1C2416]">Photo</span>
              <span className="text-xs text-[#1C2416]/70">Picture coming soon</span>
              {exp.region ? <span className="mt-1 text-xs font-bold text-[#1F4D3A]">{exp.region}</span> : null}
            </div>
          ),
        )}
      </div>
      <h1 className="mt-4 text-2xl font-bold text-[#1C2416]">{exp.title}</h1>
      <p className="mt-1 text-sm">
        {exp.region} · {durationLabel(exp.duration_minutes)}
      </p>
      {exp.supplier?.licence_number ? (
        <p className="mt-2 inline-block border-2 border-[#1C2416] bg-[#E2B15A] px-2 py-1 text-xs font-bold uppercase">
          {exp.supplier.name} · {experienceCopy.licensed}
        </p>
      ) : null}
      <p className="mt-3 text-sm">{exp.summary || exp.description}</p>

      <h2 className="mt-5 text-sm font-bold uppercase tracking-wide">{experienceCopy.included}</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
        {(exp.includes?.length ? exp.includes : ["Details from the operator"]).map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>

      <h2 className="mt-5 text-sm font-bold uppercase tracking-wide">{experienceCopy.cancellation}</h2>
      <p className="mt-2 text-sm">{policyPlain(exp.cancellation_policy)}</p>

      <h2 className="mt-5 text-sm font-bold uppercase tracking-wide">{experienceCopy.pickSlot}</h2>
      {!exp.next_slots?.length ? (
        <p className="mt-2 text-sm">{experienceCopy.noSlots}</p>
      ) : (
        <div className="mt-2 flex flex-col gap-2" role="listbox" aria-label={experienceCopy.pickSlot}>
          {exp.next_slots.map((s) => {
            const selected = s.id === slotId;
            const label = new Date(s.starts_at).toLocaleString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });
            return (
              <button
                key={s.id}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={s.remaining <= 0}
                onClick={() => setSlotId(s.id)}
                className={`border-2 border-[#1C2416] px-3 py-3 text-left text-sm ${
                  selected ? "bg-[#1F4D3A] text-white" : "bg-white"
                } disabled:opacity-40`}
              >
                {label}
                <span className="block text-xs opacity-80">{s.remaining} seats left</span>
              </button>
            );
          })}
        </div>
      )}

      <h2 className="mt-5 text-sm font-bold uppercase tracking-wide">{experienceCopy.partyStepper}</h2>
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          aria-label="Decrease party size"
          disabled={party <= 1}
          onClick={() => setParty((p) => Math.max(1, p - 1))}
          className="h-11 w-11 border-2 border-[#1C2416] bg-white text-lg font-bold disabled:opacity-40"
        >
          −
        </button>
        <span className="min-w-8 text-center font-mono text-lg font-bold" aria-live="polite">
          {party}
        </span>
        <button
          type="button"
          aria-label="Increase party size"
          disabled={party >= maxParty}
          onClick={() => setParty((p) => Math.min(maxParty, p + 1))}
          className="h-11 w-11 border-2 border-[#1C2416] bg-white text-lg font-bold disabled:opacity-40"
        >
          +
        </button>
      </div>

      <PriceRateBlock usdMinor={totalUsd} />
      <p className="mt-2 text-xs text-[#1C2416]/80">{experienceCopy.rateLockNote}</p>

      <button
        type="button"
        disabled={!slot || slot.remaining < party}
        onClick={() => slot && onCheckout(exp, slot, party)}
        className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
      >
        {experienceCopy.continueCheckout}
      </button>
    </div>
  );
}

export function PriceRateBlock({
  usdMinor,
  rate = EXPERIENCE_DISPLAY_USD_UGX_RATE,
  testId = "price-rate",
}: {
  usdMinor: number;
  rate?: number;
  testId?: string;
}) {
  return (
    <div className="mt-4 border-2 border-[#1C2416] bg-white p-3" data-testid={testId}>
      <p className="text-sm font-bold">{experienceCopy.total}</p>
      <p className="mt-1 font-mono text-lg font-bold">{formatUsdMinor(usdMinor)}</p>
      <p className="text-sm">{formatUgxApproxFromUsd(usdMinor, rate)}</p>
    </div>
  );
}

export function CheckoutBalance({
  availableMinor,
  chargeMinor,
  onTopUp,
}: {
  availableMinor: number;
  chargeMinor: number;
  onTopUp: () => void;
}) {
  const insufficient = chargeMinor > 0 && chargeMinor > availableMinor;
  return (
    <div className="mt-3 border-2 border-[#1C2416] bg-white p-3" data-testid="checkout-balance">
      <p className="text-sm">
        {experienceCopy.available}: <span className="font-mono font-bold">{formatUgxMinor(availableMinor)}</span>
      </p>
      <p className="mt-1 text-xs text-[#1C2416]/80">{experienceCopy.pendingExplain}</p>
      {insufficient ? (
        <div className="mt-3" data-testid="booking-insufficient">
          <p role="alert" className="text-sm font-bold">
            {experienceCopy.insufficient}
          </p>
          <button
            type="button"
            onClick={onTopUp}
            className="mt-2 h-11 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase"
          >
            {experienceCopy.topUpCta}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function CheckoutScreen({
  experience,
  slot,
  partySize,
  onBack,
  onTopUp,
  onBooked,
}: {
  experience: Experience;
  slot: ExperienceSlot;
  partySize: number;
  onBack: () => void;
  onTopUp: () => void;
  onBooked: (booking: ExperienceBooking) => void;
}) {
  const [balance, setBalance] = useState("0");
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const idemRef = useRef(newBookingIdempotencyKey());

  useEffect(() => {
    myWallets()
      .then((res) => {
        const wallet = res.wallets.find((w) => w.currency === "UGX") ?? res.wallets[0];
        if (wallet) setBalance(wallet.balance);
      })
      .catch(() => undefined);
  }, []);

  const totalUsd = experience.price_minor * partySize;
  const estimatedCharge = estimateChargeUgx(totalUsd, EXPERIENCE_DISPLAY_USD_UGX_RATE);
  const available = availableMinorFromBalance(balance);
  const insufficient = estimatedCharge > available;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (insufficient) {
      setNotice(experienceCopy.insufficient);
      return;
    }
    setPending(true);
    setNotice("");
    createBooking(
      {
        experience_id: experience.id,
        slot_id: slot.id,
        party_size: partySize,
        currency: "UGX",
      },
      idemRef.current,
    )
      .then((booking) => {
        upsertCachedBooking(booking);
        onBooked(booking);
      })
      .catch((err) => setNotice(actionNotice(err)))
      .finally(() => setPending(false));
  }

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{experienceCopy.checkout}</h1>
      <p className="mt-1 text-sm">{experience.title}</p>
      <p className="text-sm">
        {new Date(slot.starts_at).toLocaleString()} · {fill(experienceCopy.partyLine, { n: String(partySize) })}
      </p>

      <div className="mt-4 border-2 border-[#1C2416] bg-white p-4">
        <p className="text-sm font-bold uppercase tracking-wide">{experienceCopy.priceBreakdown}</p>
        <div className="mt-2 flex justify-between text-sm">
          <span>{experienceCopy.experiencePrice}</span>
          <span className="font-mono">{formatUsdMinor(experience.price_minor)} × {partySize}</span>
        </div>
        <div className="mt-2 flex justify-between font-bold">
          <span>{experienceCopy.total}</span>
          <span className="font-mono">{formatUsdMinor(totalUsd)}</span>
        </div>
        <p className="mt-1 text-sm">{formatUgxApproxFromUsd(totalUsd)}</p>
        <p className="mt-2 text-xs">
          {experienceCopy.rateUsed}: 1 USD ≈ {EXPERIENCE_DISPLAY_USD_UGX_RATE} UGX
        </p>
        <p className="mt-1 text-xs text-[#1C2416]/80">{experienceCopy.rateLockNote}</p>
      </div>

      <CheckoutBalance availableMinor={available} chargeMinor={estimatedCharge} onTopUp={onTopUp} />

      {notice ? (
        <p role="alert" className="mt-3 text-sm">
          {notice}
        </p>
      ) : null}

      <form onSubmit={onSubmit}>
        <button
          type="submit"
          disabled={pending || insufficient}
          data-testid="book-submit"
          className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
        >
          {pending ? experienceCopy.loading : experienceCopy.bookNow}
        </button>
      </form>
    </div>
  );
}

function InlineTopUp({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const [amount, setAmount] = useState("");
  const [last4, setLast4] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{experienceCopy.topUpCta}</h1>
      <p className="mt-2 text-sm">{experienceCopy.topUpReturn}</p>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          const pan = last4.replace(/\D/g, "");
          if (pan.length < 4 || !amount.trim()) {
            setNotice("Enter a card number and amount.");
            return;
          }
          setPending(true);
          setNotice("");
          topUpCard({ amount: amount.trim(), last4: pan.slice(-4) })
            .then(() => onDone())
            .catch((err) => setNotice(actionNotice(err)))
            .finally(() => setPending(false));
        }}
      >
        <label className="block text-sm font-bold" htmlFor="exp-topup-card">
          Card number
        </label>
        <input
          id="exp-topup-card"
          inputMode="numeric"
          value={last4}
          onChange={(e) => setLast4(e.target.value)}
          className="mt-1 h-12 w-full border-2 border-[#1C2416] px-3 font-mono"
        />
        <label className="mt-3 block text-sm font-bold" htmlFor="exp-topup-amt">
          Amount (UGX)
        </label>
        <input
          id="exp-topup-amt"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 h-12 w-full border-2 border-[#1C2416] px-3 font-mono"
        />
        {notice ? (
          <p role="alert" className="mt-3 text-sm">
            {notice}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
        >
          {pending ? experienceCopy.loading : experienceCopy.topUpCta}
        </button>
      </form>
    </div>
  );
}

function ConfirmScreen({
  booking,
  experience,
  slot,
  onTrips,
  onDone,
}: {
  booking: ExperienceBooking;
  experience: Experience;
  slot: ExperienceSlot;
  onTrips: () => void;
  onDone: () => void;
}) {
  const [qr, setQr] = useState("");

  useEffect(() => {
    QRCode.toDataURL(`virungapay://booking/${booking.reference}`, { margin: 1, width: 220 })
      .then(setQr)
      .catch(() => setQr(""));
  }, [booking.reference]);

  const meeting = fill(experienceCopy.meetingPointFallback, { region: experience.region || "—" });

  function downloadIcs() {
    const start = new Date(slot.starts_at);
    const end = new Date(start.getTime() + (experience.duration_minutes || 60) * 60_000);
    const stamp = (d: Date) =>
      d
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}Z$/, "Z");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//VirungaPay//Experiences//EN",
      "BEGIN:VEVENT",
      `UID:${booking.id}@virungapay`,
      `DTSTAMP:${stamp(new Date())}`,
      `DTSTART:${stamp(start)}`,
      `DTEND:${stamp(end)}`,
      `SUMMARY:${experience.title}`,
      `DESCRIPTION:Booking ${booking.reference}`,
      `LOCATION:${experience.region}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const blob = new Blob([ics], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${booking.reference}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div data-testid="booking-confirmation">
      <h1 className="text-2xl font-bold text-[#1C2416]">{experienceCopy.confirmation}</h1>
      <p className="mt-2 font-mono text-sm font-bold">{fill(experienceCopy.reference, { ref: booking.reference })}</p>
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt={`QR for booking ${booking.reference}`} className="mt-4 mx-auto border-2 border-[#1C2416] bg-white p-2" />
      ) : null}
      <p className="mt-4 text-sm font-bold">{experience.title}</p>
      <p className="text-sm">{new Date(slot.starts_at).toLocaleString()}</p>
      <h2 className="mt-4 text-sm font-bold uppercase">{experienceCopy.meetingPoint}</h2>
      <p className="mt-1 text-sm">{meeting}</p>
      <button
        type="button"
        onClick={downloadIcs}
        className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
      >
        {experienceCopy.addToCalendar}
      </button>
      <p className="mt-3 text-xs text-[#1C2416]/80">{experienceCopy.receiptPending}</p>
      <button
        type="button"
        onClick={onTrips}
        className="mt-3 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase"
      >
        {experienceCopy.myTrips}
      </button>
      <button type="button" onClick={onDone} className="mt-2 h-12 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase">
        {experienceCopy.experiences}
      </button>
    </div>
  );
}

function TripsScreen({ onBack, onOpen }: { onBack: () => void; onOpen: (id: string) => void }) {
  const [items, setItems] = useState<ExperienceBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setLoading(true);
    listBookings()
      .then((res) => {
        setItems(res.items);
        cacheBookings(res.items);
        setOffline(false);
      })
      .catch(() => {
        const cached = readCachedBookings();
        setItems(cached.items);
        setUpdatedAt(cached.updatedAt);
        setOffline(true);
        if (!cached.items.length) setError(experienceCopy.errorGeneric);
      })
      .finally(() => setLoading(false));
  }, []);

  const now = Date.now();
  const upcoming = items.filter((b) => b.status === "confirmed" && (!b.slot || new Date(b.slot.starts_at).getTime() >= now));
  const past = items.filter((b) => !upcoming.includes(b));

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{experienceCopy.myTrips}</h1>
      {offline && updatedAt ? (
        <p className="mt-2 border-2 border-[#1C2416] bg-[#E2B15A]/40 px-3 py-2 text-xs font-bold" role="status">
          {fill(experienceCopy.offlineBanner, { date: new Date(updatedAt).toLocaleString() })}
        </p>
      ) : null}
      {loading ? <p className="mt-4 text-sm">{experienceCopy.loading}</p> : null}
      {error ? (
        <p role="alert" className="mt-4 text-sm">
          {error}
        </p>
      ) : null}
      {!loading && !items.length ? <p className="mt-4 text-sm">{experienceCopy.emptyTrips}</p> : null}

      <Section title={experienceCopy.upcoming} items={upcoming} onOpen={onOpen} />
      <Section title={experienceCopy.past} items={past} onOpen={onOpen} />
    </div>
  );
}

function Section({
  title,
  items,
  onOpen,
}: {
  title: string;
  items: ExperienceBooking[];
  onOpen: (id: string) => void;
}) {
  if (!items.length) return null;
  return (
    <div className="mt-5">
      <h2 className="text-sm font-bold uppercase tracking-wide">{title}</h2>
      <ul className="mt-2 flex flex-col gap-2">
        {items.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => onOpen(b.id)}
              className="w-full border-2 border-[#1C2416] bg-white p-3 text-left shadow-[4px_4px_0_#1F4D3A]"
            >
              <p className="font-bold">{b.experience?.title || b.reference}</p>
              <p className="font-mono text-xs">{b.reference}</p>
              <p className="mt-1 text-xs uppercase">{statusLabel(b.status)}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function statusLabel(status: string) {
  if (status === "cancelled") return experienceCopy.cancelled;
  if (status === "fulfilled") return experienceCopy.fulfilled;
  return experienceCopy.confirmed;
}

function TripDetailScreen({ bookingId, onBack }: { bookingId: string; onBack: () => void }) {
  const [booking, setBooking] = useState<ExperienceBooking | null>(null);
  const [preview, setPreview] = useState<CancelPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    const cached = readCachedBookings().items.find((b) => b.id === bookingId) ?? null;
    if (cached) setBooking(cached);
    listBookings()
      .then((res) => {
        cacheBookings(res.items);
        const found = res.items.find((b) => b.id === bookingId) ?? null;
        if (found) setBooking(found);
      })
      .catch(() => {
        if (!cached) setNotice(experienceCopy.errorGeneric);
      })
      .finally(() => setLoading(false));
  }, [bookingId]);

  if (loading && !booking) {
    return (
      <div>
        <Back onBack={onBack} />
        <p className="text-sm">{experienceCopy.loading}</p>
      </div>
    );
  }
  if (!booking) {
    return (
      <div>
        <Back onBack={onBack} />
        <p role="alert">{notice || experienceCopy.errorGeneric}</p>
      </div>
    );
  }

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{booking.experience?.title || booking.reference}</h1>
      <p className="mt-1 font-mono text-sm">{booking.reference}</p>
      <p className="mt-1 text-sm uppercase">{statusLabel(booking.status)}</p>
      {booking.slot ? <p className="mt-2 text-sm">{new Date(booking.slot.starts_at).toLocaleString()}</p> : null}
      <p className="mt-2 font-mono text-sm">
        {formatUsdMinor(booking.price_total_minor)} · {formatUgxMinor(booking.charged_minor)}
      </p>
      {booking.fx_rate ? (
        <p className="mt-1 text-xs">
          Locked rate: 1 USD ≈ {booking.fx_rate} {booking.charged_currency}
        </p>
      ) : null}

      {booking.status === "confirmed" ? (
        <div className="mt-4">
          {!confirming ? (
            <button
              type="button"
              data-testid="cancel-start"
              onClick={() => {
                setPending(true);
                cancelPreview(booking.id)
                  .then((p) => {
                    setPreview(p);
                    setConfirming(true);
                  })
                  .catch((err) => setNotice(actionNotice(err)))
                  .finally(() => setPending(false));
              }}
              className="h-12 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
            >
              {pending ? experienceCopy.loading : experienceCopy.cancel}
            </button>
          ) : (
            <div className="border-2 border-[#1C2416] bg-white p-4" data-testid="cancel-preview">
              <p className="text-sm font-bold">{experienceCopy.cancelPreview}</p>
              <p className="mt-2 font-mono text-lg font-bold">
                {formatUgxMinor(preview?.refundable_minor ?? 0)} {preview?.refund_currency}
              </p>
              {!preview?.can_cancel && preview?.reason ? <p className="mt-2 text-sm">{preview.reason}</p> : null}
              <button
                type="button"
                disabled={pending || preview?.can_cancel === false}
                onClick={() => {
                  setPending(true);
                  cancelBooking(booking.id)
                    .then((b) => {
                      upsertCachedBooking(b);
                      setBooking(b);
                      setConfirming(false);
                    })
                    .catch((err) => setNotice(actionNotice(err)))
                    .finally(() => setPending(false));
                }}
                className="mt-3 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
              >
                {experienceCopy.cancelConfirm}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="mt-2 h-12 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
              >
                {experienceCopy.cancelKeep}
              </button>
            </div>
          )}
        </div>
      ) : null}

      {notice ? (
        <p role="alert" className="mt-3 text-sm">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
