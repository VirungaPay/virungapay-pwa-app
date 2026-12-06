"use client";

import { useEffect, useState } from "react";
import {
  actionNotice,
  findReceiptBySource,
  getReceipt,
  listReceipts,
  type ImpactReceipt,
} from "../lib/api";
import { fill, impactCopy, tipCopy } from "../lib/i18n/en";
import {
  categoryLabel,
  formatImpactAmount,
  linesMatchTotal,
  recipientTypeLabel,
} from "../lib/impact-money";

export function ReceiptLines({
  receipt,
  className = "",
}: {
  receipt: ImpactReceipt;
  className?: string;
}) {
  const lines = receipt.lines ?? [];
  const balanced = linesMatchTotal(lines, receipt.total_minor);
  return (
    <div className={className} data-testid="receipt-lines">
      <ul className="flex flex-col gap-2" aria-label="Receipt lines">
        {lines.map((line) => {
          const isFee = line.recipient_type === "platform_fee" || line.recipient_type === "partner_fee";
          return (
            <li
              key={line.id || `${line.label}-${line.sort_order}`}
              data-testid={isFee ? "receipt-fee-line" : "receipt-line"}
              className={`border-2 border-[#1C2416] p-3 ${isFee ? "bg-[#F6F1E7] text-[#5C6554]" : "bg-white"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className={`font-bold ${isFee ? "" : "text-[#1C2416]"}`}>{line.label}</p>
                  <p className="mt-1 text-xs uppercase tracking-wide">
                    <span className="sr-only">Category: </span>
                    {categoryLabel(line.category, impactCopy.category)}
                    {" · "}
                    <span className="sr-only">Recipient type: </span>
                    {recipientTypeLabel(line.recipient_type, impactCopy.recipientType)}
                  </p>
                </div>
                <p className="font-mono text-sm font-bold">
                  {formatImpactAmount(line.amount_minor, line.currency)}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      {!balanced ? (
        <p role="alert" className="mt-2 text-sm font-bold">
          Line amounts do not match the receipt total.
        </p>
      ) : null}
      <p className="mt-3 flex justify-between border-t-2 border-[#1C2416] pt-3 text-sm font-bold" data-testid="receipt-total">
        <span>Total</span>
        <span className="font-mono">{formatImpactAmount(receipt.total_minor, receipt.currency)}</span>
      </p>
    </div>
  );
}

export function ReceiptDetail({
  receipt,
  onBack,
}: {
  receipt: ImpactReceipt;
  onBack?: () => void;
}) {
  function printPdf() {
    window.print();
  }

  return (
    <div className="impact-receipt-print">
      {onBack ? (
        <button type="button" onClick={onBack} className="print:hidden text-sm font-bold uppercase text-[#1F4D3A]">
          ← {impactCopy.back}
        </button>
      ) : null}
      <header className="mt-3 border-2 border-[#1C2416] bg-white p-4 shadow-[4px_4px_0_#1F4D3A]">
        <h1 className="text-2xl font-bold text-[#1C2416]">{impactCopy.receiptTitle}</h1>
        <p className="mt-2 font-mono text-xl font-bold">
          {formatImpactAmount(receipt.total_minor, receipt.currency)}
        </p>
        <p className="mt-1 text-sm text-[#5C6554]">
          {new Date(receipt.issued_at).toLocaleString()}
        </p>
        <p className="mt-2 text-xs font-bold uppercase" data-testid="receipt-reference">
          {fill(impactCopy.receiptRef, { ref: receipt.reference })}
        </p>
        {receipt.tax_note ? (
          <p className="mt-2 text-xs italic text-[#5C6554]">{impactCopy.taxNote}</p>
        ) : null}
        {receipt.status === "void" ? (
          <p role="status" className="mt-2 text-sm font-bold">
            {impactCopy.voided}
            {receipt.void_reason ? `: ${receipt.void_reason}` : ""}
          </p>
        ) : null}
      </header>
      <div className="mt-4">
        <ReceiptLines receipt={receipt} />
      </div>
      <button
        type="button"
        onClick={printPdf}
        className="print:hidden mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase"
      >
        {impactCopy.downloadPdf}
      </button>
    </div>
  );
}

export function ReceiptById({
  id,
  onBack,
}: {
  id: string;
  onBack: () => void;
}) {
  const [receipt, setReceipt] = useState<ImpactReceipt | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getReceipt(id)
      .then(setReceipt)
      .catch((err) => setError(actionNotice(err)))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p className="mt-4 text-sm">{impactCopy.loading}</p>;
  if (error) {
    return (
      <div>
        <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
          ← {impactCopy.back}
        </button>
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      </div>
    );
  }
  if (!receipt) return null;
  return <ReceiptDetail receipt={receipt} onBack={onBack} />;
}

export function ReceiptBySource({
  sourceType,
  sourceId,
  onBack,
}: {
  sourceType: "tip" | "donation" | "booking";
  sourceId: string;
  onBack: () => void;
}) {
  const [receipt, setReceipt] = useState<ImpactReceipt | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        for (let i = 0; i < 4; i++) {
          const found = await findReceiptBySource(sourceType, sourceId);
          if (cancelled) return;
          if (found) {
            const full = found.lines?.length ? found : await getReceipt(found.id);
            if (!cancelled) setReceipt(full);
            return;
          }
          await new Promise((r) => setTimeout(r, 600));
        }
        if (!cancelled) setError("Receipt is not ready yet. Check again from History when the tip completes.");
      } catch (err) {
        if (!cancelled) setError(actionNotice(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sourceType, sourceId]);

  if (loading) return <p className="mt-4 text-sm">{impactCopy.loading}</p>;
  if (error || !receipt) {
    return (
      <div>
        <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
          ← {impactCopy.back}
        </button>
        <p role="alert" className="mt-3 text-sm">
          {error || impactCopy.errorGeneric}
        </p>
      </div>
    );
  }
  return <ReceiptDetail receipt={receipt} onBack={onBack} />;
}

export function ReceiptsList({
  onOpen,
  onBack,
}: {
  onOpen: (id: string) => void;
  onBack?: () => void;
}) {
  const [items, setItems] = useState<ImpactReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    listReceipts({ limit: 30 })
      .then((page) => setItems(page.items))
      .catch((err) => setError(actionNotice(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      {onBack ? (
        <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
          ← {impactCopy.back}
        </button>
      ) : null}
      <h1 className="mt-3 text-2xl font-bold text-[#1C2416]">{impactCopy.receiptTitle}</h1>
      {loading ? <p className="mt-4 text-sm">{impactCopy.loading}</p> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      ) : null}
      {!loading && !error && items.length === 0 ? (
        <p className="mt-4 text-sm">{impactCopy.emptyReceipts}</p>
      ) : null}
      <ul className="mt-4 flex flex-col gap-3">
        {items.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onOpen(r.id)}
              className="w-full border-2 border-[#1C2416] bg-white p-4 text-left shadow-[4px_4px_0_#1F4D3A]"
            >
              <div className="flex justify-between gap-3">
                <p className="font-bold font-mono">{formatImpactAmount(r.total_minor, r.currency)}</p>
                <span className="text-xs font-bold uppercase">{r.source_type}</span>
              </div>
              <p className="mt-1 text-xs text-[#5C6554]">{r.reference}</p>
              <p className="mt-1 text-xs text-[#5C6554]">{new Date(r.issued_at).toLocaleString()}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Exported for tests — round-up opt-in toggle. */
export function RoundUpToggle({
  enabled,
  amountMinor,
  projectName,
  onChange,
  onProjectClick,
}: {
  enabled: boolean;
  amountMinor: number;
  projectName: string;
  onChange: (next: boolean) => void;
  onProjectClick?: () => void;
}) {
  const id = "roundup-toggle";
  return (
    <div className="mt-4 border-2 border-[#1C2416] bg-[#F6F1E7] p-3" data-testid="roundup-toggle">
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          checked={enabled}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-1 h-5 w-5 border-2 border-[#1C2416]"
        />
        <div>
          <label htmlFor={id} className="text-sm font-bold text-[#1C2416]">
            <span className="block">{tipCopy.roundupToggle}</span>
            <span className="mt-1 block font-normal">
              {fill(tipCopy.roundupBlurb, {
                amount: formatImpactAmount(amountMinor),
                project: projectName,
              })}
            </span>
          </label>
          {onProjectClick ? (
            <button
              type="button"
              onClick={onProjectClick}
              className="mt-2 block text-sm font-bold text-[#1F4D3A] underline"
            >
              {tipCopy.roundupProjectLink}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

