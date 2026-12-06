"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import {
  actionNotice,
  createDonation,
  createFairTip,
  fetchGuide,
  listFairTips,
  listImpactProjects,
  myWallets,
  resolvePayee,
  splitFairTips,
  type FairTip,
  type GuideEntry,
  type ImpactProject,
  type PublicPayee,
} from "../lib/api";
import { fill, tipCopy } from "../lib/i18n/en";
import { suggestedRoundupMinor } from "../lib/impact-money";
import {
  availableMinorFromBalance,
  feeMinor,
  formatUgx,
  formatUsdApprox,
  newIdempotencyKey,
  parseUgxInput,
  totalMinor,
} from "../lib/tip-money";
import { tokenFromTipQr } from "../lib/tip-qr";
import { ReceiptById, ReceiptBySource, ReceiptsList, RoundUpToggle } from "./impact-receipt";
import { TripImpact } from "./trip-impact";

type Step =
  | { name: "hub" }
  | { name: "guide" }
  | { name: "scan" }
  | { name: "confirm"; payee: PublicPayee; returnFromTopUp?: boolean }
  | { name: "success"; tip: FairTip; thankYou: string }
  | { name: "tip-receipt"; tipId: string; tip: FairTip; thankYou: string }
  | { name: "team" }
  | { name: "history" }
  | { name: "receipts" }
  | { name: "receipt"; id: string }
  | { name: "impact" }
  | { name: "topup"; returnTo: Extract<Step, { name: "confirm" }> };

type TeamMember = { payee: PublicPayee; amountMinor: number };

export function PayAndTip({ onBack }: { onBack: () => void }) {
  const [step, setStep] = useState<Step>({ name: "hub" });

  if (step.name === "guide") return <GuideScreen onBack={() => setStep({ name: "hub" })} />;
  if (step.name === "scan") {
    return (
      <ScanScreen
        onBack={() => setStep({ name: "hub" })}
        onResolved={(payee) => setStep({ name: "confirm", payee })}
      />
    );
  }
  if (step.name === "confirm") {
    return (
      <ConfirmScreen
        payee={step.payee}
        onBack={() => setStep({ name: "hub" })}
        onTopUp={() => setStep({ name: "topup", returnTo: step })}
        onSuccess={(tip, thankYou) => setStep({ name: "success", tip, thankYou })}
      />
    );
  }
  if (step.name === "topup") {
    return (
      <div>
        <Back onBack={() => setStep(step.returnTo)} />
        <InlineTopUp onDone={() => setStep({ ...step.returnTo, returnFromTopUp: true })} />
      </div>
    );
  }
  if (step.name === "success") {
    return (
      <SuccessScreen
        tip={step.tip}
        thankYou={step.thankYou}
        onHistory={() => setStep({ name: "history" })}
        onReceipt={() =>
          setStep({ name: "tip-receipt", tipId: step.tip.id, tip: step.tip, thankYou: step.thankYou })
        }
        onDone={() => setStep({ name: "hub" })}
      />
    );
  }
  if (step.name === "team") {
    return (
      <TeamScreen
        onBack={() => setStep({ name: "hub" })}
        onSuccess={(tip) => setStep({ name: "success", tip, thankYou: "" })}
      />
    );
  }
  if (step.name === "history") {
    return (
      <HistoryScreen
        onBack={() => setStep({ name: "hub" })}
        onReceipts={() => setStep({ name: "receipts" })}
      />
    );
  }
  if (step.name === "receipts") {
    return (
      <ReceiptsList
        onBack={() => setStep({ name: "history" })}
        onOpen={(id) => setStep({ name: "receipt", id })}
      />
    );
  }
  if (step.name === "receipt") {
    return <ReceiptById id={step.id} onBack={() => setStep({ name: "receipts" })} />;
  }
  if (step.name === "tip-receipt") {
    return (
      <ReceiptBySource
        sourceType="tip"
        sourceId={step.tipId}
        onBack={() => setStep({ name: "success", tip: step.tip, thankYou: step.thankYou })}
      />
    );
  }
  if (step.name === "impact") {
    return <TripImpact onBack={() => setStep({ name: "hub" })} />;
  }

  return (
    <div>
      <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
        ← {tipCopy.back}
      </button>
      <h1 className="mt-3 text-2xl font-bold text-[#1C2416]">{tipCopy.payAndTip}</h1>
      <p className="mt-2 text-sm">{tipCopy.payAndTipBlurb}</p>
      <div className="mt-4 flex flex-col gap-3">
        <HubCard title={tipCopy.scanTitle} text={tipCopy.scanExplain} onClick={() => setStep({ name: "scan" })} />
        <HubCard title={tipCopy.guide} text="Fair tip ranges for Uganda parks and services." onClick={() => setStep({ name: "guide" })} />
        <HubCard title={tipCopy.teamTip} text={tipCopy.teamBlurb} onClick={() => setStep({ name: "team" })} />
        <HubCard title={tipCopy.history} text="Sent, pending, failed, and refunded tips." onClick={() => setStep({ name: "history" })} />
        <HubCard title={tipCopy.receiptsList} text="Impact receipts from tips and donations." onClick={() => setStep({ name: "receipts" })} />
        <HubCard title="Trip impact" text="See estimated local spend and share your impact." onClick={() => setStep({ name: "impact" })} />
      </div>
    </div>
  );
}

function HubCard({ title, text, onClick }: { title: string; text: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border-2 border-[#1C2416] bg-white p-4 text-left text-[#1C2416] shadow-[4px_4px_0_#E2B15A]"
    >
      <p className="font-bold">{title}</p>
      <p className="mt-1 text-sm leading-snug">{text}</p>
    </button>
  );
}

function Back({ onBack }: { onBack: () => void }) {
  return (
    <button type="button" onClick={onBack} className="mb-3 text-sm font-bold uppercase text-[#1F4D3A]">
      ← {tipCopy.back}
    </button>
  );
}

function GuideScreen({ onBack }: { onBack: () => void }) {
  const [tab, setTab] = useState<"tip" | "service_price">("tip");
  const [region, setRegion] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<GuideEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine);
  const [updatedAt, setUpdatedAt] = useState(localStorage.getItem("virungapay.guide.updated_at") ?? "");

  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    fetchGuide({ kind: tab, region: region || undefined })
      .then((result) => {
        if (!active) return;
        setItems(result.items);
        const stamp = localStorage.getItem("virungapay.guide.updated_at") ?? "";
        setUpdatedAt(stamp);
      })
      .catch((err) => {
        if (!active) return;
        const cached = localStorage.getItem(`virungapay.guide.body:/v1/guide?kind=${tab}${region ? `&region=${region}` : ""}`);
        // try loose cache keys
        const fallback = Object.keys(localStorage)
          .filter((k) => k.startsWith("virungapay.guide.body:"))
          .map((k) => localStorage.getItem(k))
          .find(Boolean);
        const raw = cached ?? fallback;
        if (raw) {
          try {
            setItems((JSON.parse(raw) as { items: GuideEntry[] }).items);
            setOffline(true);
            return;
          } catch {
            // fall through
          }
        }
        setError(actionNotice(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, region]);

  const regions = useMemo(() => {
    const set = new Set(items.map((i) => i.region).filter(Boolean));
    return Array.from(set).sort();
  }, [items]);

  const filtered = items.filter((item) => {
    if (region && item.region !== region) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return item.label.toLowerCase().includes(q) || item.code.toLowerCase().includes(q);
  });

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{tipCopy.guide}</h1>
      {offline && updatedAt ? (
        <p role="status" className="mt-2 border-2 border-[#1C2416] bg-[#F6F1E7] px-3 py-2 text-sm">
          {fill(tipCopy.offlineBanner, { date: new Date(updatedAt).toLocaleString() })}
        </p>
      ) : null}
      <div className="mt-4 grid grid-cols-2 gap-2" role="tablist" aria-label="Guide kind">
        {(
          [
            ["tip", tipCopy.tipsTab],
            ["service_price", tipCopy.fairPricesTab],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-11 border-2 border-[#1C2416] text-sm font-bold uppercase ${
              tab === id ? "bg-[#1F4D3A] text-white" : "bg-white text-[#1C2416]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm font-bold text-[#1C2416]" htmlFor="guide-search">
        {tipCopy.searchPlaceholder}
      </label>
      <input
        id="guide-search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="mt-1 h-12 w-full border-2 border-[#1C2416] bg-white px-3"
        placeholder={tipCopy.searchPlaceholder}
      />
      <label className="mt-3 block text-sm font-bold text-[#1C2416]" htmlFor="guide-region">
        Region
      </label>
      <select
        id="guide-region"
        value={region}
        onChange={(e) => setRegion(e.target.value)}
        className="mt-1 h-12 w-full border-2 border-[#1C2416] bg-white px-3"
      >
        <option value="">{tipCopy.regionAll}</option>
        {regions.map((r) => (
          <option key={r} value={r}>
            {r}
          </option>
        ))}
      </select>
      {loading ? <GuideSkeleton /> : null}
      {error ? (
        <p role="alert" className="mt-4 text-sm text-[#1C2416]">
          {error}
        </p>
      ) : null}
      {!loading && !error && filtered.length === 0 ? (
        <p className="mt-4 text-sm">{tipCopy.emptyGuide}</p>
      ) : null}
      <ul className="mt-4 flex flex-col gap-3">
        {filtered.map((entry) => (
          <li key={entry.id} className="border-2 border-[#1C2416] bg-white p-4 shadow-[4px_4px_0_#E2B15A]">
            <p className="font-bold text-[#1C2416]">{entry.label}</p>
            <p className="mt-1 text-sm">
              {formatUgx(entry.min_minor)} – {formatUgx(entry.max_minor)}
            </p>
            <p className="mt-1 text-sm">
              {tipCopy.suggested}: {formatUgx(entry.suggested_minor)}
              {entry.suggested_usd_minor != null ? ` ${formatUsdApprox(entry.suggested_usd_minor)}` : ""}
              {" · "}
              {tipCopy.unit[entry.unit] ?? entry.unit}
            </p>
            {entry.reviewed_at ? (
              <p className="mt-2 text-xs text-[#5C6554]">
                {fill(tipCopy.reviewed, { date: new Date(entry.reviewed_at).toLocaleDateString() })}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function GuideSkeleton() {
  return (
    <div className="mt-4 flex flex-col gap-3" aria-busy="true" aria-label={tipCopy.loading}>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-24 animate-pulse border-2 border-[#1C2416] bg-[#E8E2D6]" />
      ))}
    </div>
  );
}

function ScanScreen({ onBack, onResolved }: { onBack: () => void; onResolved: (payee: PublicPayee) => void }) {
  const regionId = `tip-qr-${useId().replace(/:/g, "")}`;
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [cameraDown, setCameraDown] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [code, setCode] = useState("");
  const busy = useRef(false);
  const onResolvedRef = useRef(onResolved);

  useEffect(() => {
    onResolvedRef.current = onResolved;
  }, [onResolved]);

  async function resolveToken(raw: string, camera?: Html5Qrcode | null) {
    if (busy.current) return;
    const tokenValue = tokenFromTipQr(raw);
    if (!tokenValue) {
      setNotice("That is not a VirungaPay tip code.");
      return;
    }
    busy.current = true;
    setPending(true);
    setNotice("");
    if (camera?.isScanning) camera.pause(true);
    try {
      const payee = await resolvePayee(tokenValue);
      if (camera?.isScanning) await camera.stop();
      onResolvedRef.current(payee);
    } catch (err) {
      setNotice(actionNotice(err));
      busy.current = false;
      setPending(false);
      if (camera?.isScanning) camera.resume();
    }
  }

  useEffect(() => {
    let active = true;
    let scanner: Html5Qrcode | null = null;
    // Automated browsers skip camera — use the enter-code path only.
    if (typeof navigator !== "undefined" && navigator.webdriver) {
      setCameraDown(true);
      setNotice(tipCopy.scanDenied);
      return;
    }
    (async () => {
      // Prefer native BarcodeDetector when present; otherwise html5-qrcode.
      const Detector = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (src: ImageBitmapSource) => Promise<{ rawValue: string }[]>;
          };
        }
      ).BarcodeDetector;
      if (Detector && navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
            audio: false,
          });
          if (!active) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          const host = document.getElementById(regionId);
          if (!host) {
            stream.getTracks().forEach((t) => t.stop());
            throw new Error("missing host");
          }
          const video = document.createElement("video");
          video.setAttribute("playsinline", "true");
          video.muted = true;
          video.className = "w-full";
          host.innerHTML = "";
          host.appendChild(video);
          video.srcObject = stream;
          await video.play();
          const detector = new Detector({ formats: ["qr_code"] });
          const tick = async () => {
            if (!active || busy.current) return;
            try {
              const codes = await detector.detect(video);
              if (codes[0]?.rawValue) {
                stream.getTracks().forEach((t) => t.stop());
                await resolveToken(codes[0].rawValue);
                return;
              }
            } catch {
              // keep scanning
            }
            if (active) requestAnimationFrame(() => void tick());
          };
          requestAnimationFrame(() => void tick());
          return;
        } catch {
          // fall through to html5-qrcode
        }
      }
      const { Html5Qrcode } = await import("html5-qrcode");
      if (!active) return;
      scanner = new Html5Qrcode(regionId, { verbose: false });
      await scanner.start(
        { facingMode: "environment" },
        { fps: 8, qrbox: { width: 220, height: 220 } },
        (text) => {
          void resolveToken(text, scanner);
        },
        () => undefined,
      );
    })().catch(() => {
      if (active) {
        setCameraDown(true);
        setNotice(tipCopy.scanDenied);
      }
    });
    return () => {
      active = false;
      if (scanner?.isScanning) void scanner.stop().catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, regionId]);

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{tipCopy.scanTitle}</h1>
      <p className="mt-2 text-sm">{tipCopy.scanExplain}</p>
      <div id={regionId} className="mt-4 min-h-56 overflow-hidden border-2 border-[#1C2416] bg-black [&_video]:w-full" />
      {cameraDown ? (
        <p role="status" className="mt-2 text-sm">
          {tipCopy.scanDenied}
        </p>
      ) : null}
      {cameraDown ? (
        <button
          type="button"
          onClick={() => {
            busy.current = false;
            setCameraDown(false);
            setNotice("");
            setAttempt((n) => n + 1);
          }}
          className="mt-2 h-11 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
        >
          {tipCopy.scanAllow}
        </button>
      ) : null}
      {notice ? (
        <p role="alert" className="mt-2 text-sm">
          {notice}
        </p>
      ) : null}
      {pending ? <p className="mt-2 text-sm">{tipCopy.loading}</p> : null}
      <div className="mt-4">
        <label className="block text-sm font-bold" htmlFor="tip-code">
          {tipCopy.enterCode}
        </label>
        <input
          id="tip-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="mt-1 h-12 w-full border-2 border-[#1C2416] bg-white px-3 font-mono"
          placeholder={tipCopy.codePlaceholder}
          autoComplete="off"
        />
        <button
          type="button"
          data-testid="tip-lookup"
          disabled={pending}
          onClick={() => {
            busy.current = false;
            void resolveToken(code);
          }}
          className="mt-3 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
        >
          {tipCopy.lookup}
        </button>
      </div>
    </div>
  );
}

function ConfirmScreen({
  payee,
  onBack,
  onTopUp,
  onSuccess,
}: {
  payee: PublicPayee;
  onBack: () => void;
  onTopUp: () => void;
  onSuccess: (tip: FairTip, thankYou: string) => void;
}) {
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [balance, setBalance] = useState("0");
  const [chips, setChips] = useState<number[]>([]);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [roundup, setRoundup] = useState(false);
  const [project, setProject] = useState<ImpactProject | null>(null);
  const idemRef = useRef(newIdempotencyKey());
  const donateIdemRef = useRef(newIdempotencyKey());

  useEffect(() => {
    myWallets()
      .then((res) => {
        const wallet = res.wallets.find((w) => w.currency === "UGX") ?? res.wallets[0];
        if (wallet) setBalance(wallet.balance);
      })
      .catch(() => undefined);
    fetchGuide({ kind: "tip" })
      .then((res) => {
        const match = res.items.filter((e) => e.code.includes(payee.role) || e.label.toLowerCase().includes(payee.role));
        const suggestions = (match.length ? match : res.items.slice(0, 3)).map((e) => e.suggested_minor);
        setChips(Array.from(new Set(suggestions)).slice(0, 4));
      })
      .catch(() => undefined);
    listImpactProjects()
      .then((res) => setProject(res.items[0] ?? null))
      .catch(() => undefined);
  }, [payee.role]);

  const amountMinor = parseUgxInput(amount) ?? 0;
  const tipTotal = totalMinor(amountMinor);
  const roundupMinor = suggestedRoundupMinor(tipTotal);
  const spendTotal = tipTotal + (roundup && project ? roundupMinor : 0);
  const available = availableMinorFromBalance(balance);
  const insufficient = amountMinor > 0 && spendTotal > available;
  const blocked = payee.status !== "verified";

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (blocked) {
      setNotice(tipCopy.notVerified);
      return;
    }
    if (!payee.id) {
      setNotice(tipCopy.errorGeneric);
      return;
    }
    if (!amountMinor) {
      setNotice("Enter a tip amount.");
      return;
    }
    if (insufficient) {
      setNotice(tipCopy.insufficient);
      return;
    }
    setPending(true);
    setNotice("");
    createFairTip(
      { payee_id: payee.id, amount_minor: amountMinor, currency: "UGX", message: message.trim() || undefined },
      idemRef.current,
    )
      .then(async (tip) => {
        if (roundup && project && roundupMinor > 0) {
          try {
            await createDonation(
              {
                project_id: project.id,
                amount_minor: roundupMinor,
                currency: "UGX",
                is_roundup: true,
              },
              donateIdemRef.current,
            );
          } catch {
            // Tip already succeeded; surface donation failure without blocking success.
            setNotice("Tip sent. Round-up donation could not be completed.");
          }
        }
        onSuccess(tip, message.trim());
      })
      .catch((err) => {
        setNotice(actionNotice(err));
        // keep same idempotency key so retry of same confirm is safe
      })
      .finally(() => setPending(false));
  }

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{tipCopy.confirmTitle}</h1>
      <div className="mt-4 border-2 border-[#1C2416] bg-white p-4 shadow-[4px_4px_0_#1F4D3A]">
        {payee.photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={payee.photo_url} alt="" className="mb-3 h-16 w-16 border-2 border-[#1C2416] object-cover" />
        ) : (
          <div className="mb-3 flex h-16 w-16 items-center justify-center border-2 border-[#1C2416] bg-[#F6F1E7] font-bold" aria-hidden>
            {payee.display_name.slice(0, 1)}
          </div>
        )}
        <p className="text-lg font-bold text-[#1C2416]">{payee.display_name}</p>
        <p className="text-sm capitalize">{payee.role.replaceAll("_", " ")}</p>
        {payee.status === "verified" ? (
          <p className="mt-2 inline-block border-2 border-[#1C2416] bg-[#E2B15A] px-2 py-1 text-xs font-bold uppercase">
            <span className="sr-only">Status: </span>
            {tipCopy.verified}
          </p>
        ) : (
          <p role="alert" className="mt-2 text-sm font-bold">
            {tipCopy.notVerified}
          </p>
        )}
        <p className="mt-2 text-sm">{fill(tipCopy.maskedNumber, { last4: payee.msisdn_last4 })}</p>
      </div>
      {blocked ? null : (
        <form className="mt-4" onSubmit={onSubmit}>
          <p className="text-sm font-bold">{tipCopy.amountLabel}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {chips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setAmount(String(chip))}
                className={`h-10 border-2 border-[#1C2416] px-3 text-sm font-bold ${
                  amountMinor === chip ? "bg-[#1F4D3A] text-white" : "bg-white"
                }`}
              >
                {formatUgx(chip)}
              </button>
            ))}
          </div>
          <label className="mt-3 block text-sm font-bold" htmlFor="tip-amount">
            {tipCopy.customAmount}
          </label>
          <input
            id="tip-amount"
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 h-12 w-full border-2 border-[#1C2416] bg-white px-3 font-mono"
          />
          <label className="mt-3 block text-sm font-bold" htmlFor="tip-message">
            {tipCopy.messageLabel}
          </label>
          <input
            id="tip-message"
            maxLength={140}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={tipCopy.messagePlaceholder}
            className="mt-1 h-12 w-full border-2 border-[#1C2416] bg-white px-3"
          />
          <div className="mt-4">
            <TipTotals amountMinor={amountMinor} availableMinor={available} />
          </div>
          {project ? (
            <RoundUpToggle
              enabled={roundup}
              amountMinor={roundupMinor}
              projectName={project.name}
              onChange={setRoundup}
            />
          ) : null}
          {insufficient ? (
            <div className="mt-3 border-2 border-[#1C2416] bg-[#F6F1E7] p-3">
              <button
                type="button"
                onClick={onTopUp}
                className="h-11 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase"
              >
                {tipCopy.topUpCta}
              </button>
            </div>
          ) : null}
          {notice ? (
            <p role="alert" className="mt-3 text-sm">
              {notice}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pending || insufficient || blocked}
            className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
          >
            {pending ? tipCopy.loading : tipCopy.sendTip}
          </button>
        </form>
      )}
    </div>
  );
}

function InlineTopUp({ onDone }: { onDone: () => void }) {
  const [amount, setAmount] = useState("");
  const [last4, setLast4] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  return (
    <div>
      <h1 className="text-2xl font-bold text-[#1C2416]">{tipCopy.topUpCta}</h1>
      <p className="mt-2 text-sm">Add UGX, then return to confirm your tip.</p>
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
          import("../lib/api")
            .then(({ topUpCard }) => topUpCard({ amount: amount.trim(), last4: pan.slice(-4) }))
            .then(() => onDone())
            .catch((err) => setNotice(actionNotice(err)))
            .finally(() => setPending(false));
        }}
      >
        <label className="block text-sm font-bold" htmlFor="topup-card">
          Card number
        </label>
        <input
          id="topup-card"
          inputMode="numeric"
          value={last4}
          onChange={(e) => setLast4(e.target.value)}
          className="mt-1 h-12 w-full border-2 border-[#1C2416] px-3 font-mono"
        />
        <label className="mt-3 block text-sm font-bold" htmlFor="topup-amt">
          Amount (UGX)
        </label>
        <input
          id="topup-amt"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="mt-1 h-12 w-full border-2 border-[#1C2416] px-3 font-mono"
        />
        {notice ? (
          <p role="alert" className="mt-2 text-sm">
            {notice}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
        >
          {pending ? tipCopy.loading : tipCopy.topUpCta}
        </button>
      </form>
    </div>
  );
}

function SuccessScreen({
  tip,
  thankYou,
  onHistory,
  onReceipt,
  onDone,
}: {
  tip: FairTip;
  thankYou: string;
  onHistory: () => void;
  onReceipt: () => void;
  onDone: () => void;
}) {
  const title = tip.status === "sent" ? tipCopy.successTitle : tipCopy.successPending;
  return (
    <div>
      <div className="border-2 border-[#1C2416] bg-white p-5 shadow-[4px_4px_0_#E2B15A]">
        <h1 className="text-2xl font-bold text-[#1C2416]">{title}</h1>
        <p className="mt-2 text-sm">
          {formatUgx(tip.amount_minor)} · {tipCopy.status[tip.status] ?? tip.status}
        </p>
        {thankYou ? <p className="mt-3 text-sm italic">&ldquo;{thankYou}&rdquo;</p> : null}
      </div>
      <button
        type="button"
        data-testid="view-impact-receipt"
        onClick={onReceipt}
        className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase"
      >
        {tipCopy.viewImpactReceipt}
      </button>
      <button
        type="button"
        onClick={onHistory}
        className="mt-3 h-12 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
      >
        {tipCopy.receipt}
      </button>
      <button
        type="button"
        onClick={onDone}
        className="mt-3 h-12 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
      >
        {tipCopy.done}
      </button>
    </div>
  );
}

function TeamScreen({ onBack, onSuccess }: { onBack: () => void; onSuccess: (tip: FairTip) => void }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [message, setMessage] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [scanning, setScanning] = useState(false);
  const idemRef = useRef(newIdempotencyKey());

  function evenSplit() {
    if (!members.length) return;
    const base = 10000;
    const each = Math.floor(base / members.length);
    setMembers(members.map((m) => ({ ...m, amountMinor: each })));
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!members.length) {
      setNotice("Add at least one verified payee.");
      return;
    }
    if (members.some((m) => m.payee.status !== "verified" || !m.payee.id)) {
      setNotice(tipCopy.notVerified);
      return;
    }
    if (members.some((m) => m.amountMinor <= 0)) {
      setNotice("Enter an amount for each person.");
      return;
    }
    setPending(true);
    setNotice("");
    splitFairTips(
      {
        items: members.map((m) => ({ payee_id: m.payee.id!, amount_minor: m.amountMinor })),
        message: message.trim() || undefined,
      },
      idemRef.current,
    )
      .then((res) => onSuccess(res.items[0]))
      .catch((err) => setNotice(actionNotice(err)))
      .finally(() => setPending(false));
  }

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{tipCopy.teamTip}</h1>
      <p className="mt-2 text-sm">{tipCopy.teamBlurb}</p>
      <button
        type="button"
        onClick={() => setScanning(true)}
        className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase"
      >
        {tipCopy.scanAnother}
      </button>
      {scanning ? (
        <div className="mt-3">
          <ScanScreen
            onBack={() => setScanning(false)}
            onResolved={(payee) => {
              setScanning(false);
              if (members.some((m) => m.payee.id === payee.id)) return;
              setMembers((prev) => [...prev, { payee, amountMinor: 10000 }]);
            }}
          />
        </div>
      ) : null}
      <ul className="mt-4 flex flex-col gap-3">
        {members.map((m, index) => (
          <li key={m.payee.id ?? index} className="border-2 border-[#1C2416] bg-white p-3">
            <p className="font-bold">{m.payee.display_name}</p>
            <label className="mt-2 block text-sm" htmlFor={`team-amt-${index}`}>
              Amount
            </label>
            <input
              id={`team-amt-${index}`}
              inputMode="numeric"
              value={m.amountMinor || ""}
              onChange={(e) => {
                const value = parseUgxInput(e.target.value) ?? 0;
                setMembers((prev) => prev.map((row, i) => (i === index ? { ...row, amountMinor: value } : row)));
              }}
              className="mt-1 h-11 w-full border-2 border-[#1C2416] px-3 font-mono"
            />
          </li>
        ))}
      </ul>
      <button type="button" onClick={evenSplit} className="mt-3 h-11 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase">
        {tipCopy.applyWeights}
      </button>
      <form onSubmit={onSubmit} className="mt-3">
        <label className="block text-sm font-bold" htmlFor="team-msg">
          {tipCopy.messageLabel}
        </label>
        <input
          id="team-msg"
          value={message}
          maxLength={140}
          onChange={(e) => setMessage(e.target.value)}
          className="mt-1 h-12 w-full border-2 border-[#1C2416] px-3"
        />
        {notice ? (
          <p role="alert" className="mt-2 text-sm">
            {notice}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={pending}
          className="mt-3 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
        >
          {pending ? tipCopy.loading : tipCopy.confirmTeam}
        </button>
      </form>
    </div>
  );
}

function HistoryScreen({ onBack, onReceipts }: { onBack: () => void; onReceipts: () => void }) {
  const [items, setItems] = useState<FairTip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState<string | undefined>();

  function load(next?: string) {
    setLoading(true);
    setError("");
    listFairTips({ cursor: next, limit: 20 })
      .then((page) => {
        setItems((prev) => (next ? [...prev, ...page.items] : page.items));
        setCursor(page.next_cursor);
      })
      .catch((err) => setError(actionNotice(err)))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      <Back onBack={onBack} />
      <h1 className="text-2xl font-bold text-[#1C2416]">{tipCopy.history}</h1>
      <button
        type="button"
        onClick={onReceipts}
        className="mt-3 h-11 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
      >
        {tipCopy.receiptsList}
      </button>
      {loading && items.length === 0 ? <GuideSkeleton /> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      ) : null}
      {!loading && items.length === 0 && !error ? <p className="mt-4 text-sm">{tipCopy.emptyHistory}</p> : null}
      <ul className="mt-4 flex flex-col gap-3">
        {items.map((tip) => (
          <li key={tip.id} className="border-2 border-[#1C2416] bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold">{formatUgx(tip.amount_minor)}</p>
                <p className="text-xs text-[#5C6554]">{new Date(tip.created_at).toLocaleString()}</p>
              </div>
              <span className="border-2 border-[#1C2416] px-2 py-1 text-xs font-bold uppercase">
                <span className="sr-only">Status: </span>
                {tipCopy.status[tip.status] ?? tip.status}
              </span>
            </div>
            {tip.message ? <p className="mt-2 text-sm">{tip.message}</p> : null}
          </li>
        ))}
      </ul>
      {cursor ? (
        <button
          type="button"
          onClick={() => load(cursor)}
          className="mt-4 h-11 w-full border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
        >
          Load more
        </button>
      ) : null}
    </div>
  );
}

/** Exported for unit tests: fee / total / insufficient balance display. */
export function TipTotals({
  amountMinor,
  availableMinor,
}: {
  amountMinor: number;
  availableMinor: number;
}) {
  const fee = feeMinor(amountMinor);
  const total = totalMinor(amountMinor);
  const insufficient = amountMinor > 0 && total > availableMinor;
  return (
    <div>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between">
          <dt>{tipCopy.feeLine}</dt>
          <dd data-testid="tip-fee">{formatUgx(fee)}</dd>
        </div>
        <div className="flex justify-between font-bold">
          <dt>{tipCopy.totalLine}</dt>
          <dd data-testid="tip-total">{formatUgx(total)}</dd>
        </div>
        <div className="flex justify-between">
          <dt>{tipCopy.available}</dt>
          <dd data-testid="tip-available">{formatUgx(availableMinor)}</dd>
        </div>
      </dl>
      {insufficient ? (
        <p role="alert" data-testid="tip-insufficient" className="mt-2 text-sm font-bold">
          {tipCopy.insufficient}
        </p>
      ) : null}
    </div>
  );
}
