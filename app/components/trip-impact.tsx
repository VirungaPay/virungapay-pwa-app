"use client";

import { useEffect, useState } from "react";
import {
  actionNotice,
  createImpactShare,
  impactSummary,
  listImpactProjects,
  revokeImpactShare,
  type ImpactProject,
  type ImpactSummary,
  type ShareLink,
} from "../lib/api";
import { fill, impactCopy } from "../lib/i18n/en";
import {
  categoryLabel,
  formatImpactAmount,
  recipientTypeLabel,
} from "../lib/impact-money";
import { ReceiptById, ReceiptsList } from "./impact-receipt";

type View =
  | { name: "summary" }
  | { name: "receipts" }
  | { name: "receipt"; id: string }
  | { name: "projects" }
  | { name: "project"; id: string }
  | { name: "share" };

export function TripImpact({ onBack }: { onBack?: () => void }) {
  const [view, setView] = useState<View>({ name: "summary" });

  if (view.name === "receipts") {
    return (
      <ReceiptsList
        onBack={() => setView({ name: "summary" })}
        onOpen={(id) => setView({ name: "receipt", id })}
      />
    );
  }
  if (view.name === "receipt") {
    return <ReceiptById id={view.id} onBack={() => setView({ name: "receipts" })} />;
  }
  if (view.name === "projects") {
    return (
      <ProjectsScreen
        onBack={() => setView({ name: "summary" })}
        onOpen={(id) => setView({ name: "project", id })}
      />
    );
  }
  if (view.name === "project") {
    return <ProjectDetail id={view.id} onBack={() => setView({ name: "projects" })} />;
  }
  if (view.name === "share") {
    return <ShareScreen onBack={() => setView({ name: "summary" })} />;
  }

  return (
    <SummaryScreen
      onBack={onBack}
      onReceipts={() => setView({ name: "receipts" })}
      onProjects={() => setView({ name: "projects" })}
      onShare={() => setView({ name: "share" })}
    />
  );
}

function SummaryScreen({
  onBack,
  onReceipts,
  onProjects,
  onShare,
}: {
  onBack?: () => void;
  onReceipts: () => void;
  onProjects: () => void;
  onShare: () => void;
}) {
  const [summary, setSummary] = useState<ImpactSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    impactSummary()
      .then(setSummary)
      .catch((err) => setError(actionNotice(err)))
      .finally(() => setLoading(false));
  }, []);

  const individuals = summary?.by_recipient_type?.individual ?? 0;
  const rest = summary ? summary.total_minor - individuals : 0;

  return (
    <div>
      {onBack ? (
        <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
          ← {impactCopy.back}
        </button>
      ) : null}
      <h1 className="mt-3 text-2xl font-bold text-[#1C2416]">{impactCopy.tripImpact}</h1>
      <p className="mt-2 text-sm">{impactCopy.tripImpactBlurb}</p>
      {loading ? <p className="mt-4 text-sm">{impactCopy.loading}</p> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      ) : null}
      {!loading && !error && summary && summary.total_minor === 0 ? (
        <p className="mt-4 text-sm">{impactCopy.emptyImpact}</p>
      ) : null}
      {summary && summary.total_minor > 0 ? (
        <>
          <div className="mt-4 grid grid-cols-1 gap-3">
            <Stat label={impactCopy.spentLocally} value={formatImpactAmount(summary.total_minor, summary.currency)} estimated />
            <Stat label={impactCopy.peoplePaid} value={String(summary.local_people_paid)} />
            <Stat
              label={impactCopy.projectsSupported}
              value={String(summary.project_names?.length ?? 0)}
            />
          </div>
          <section className="mt-6" aria-labelledby="impact-cat">
            <h2 id="impact-cat" className="text-lg font-bold">
              {impactCopy.byCategory}
            </h2>
            <SimpleBars
              data={summary.by_category}
              total={summary.total_minor}
              labelFor={(k) => categoryLabel(k, impactCopy.category)}
              currency={summary.currency}
            />
          </section>
          <section className="mt-6" aria-labelledby="impact-rec">
            <h2 id="impact-rec" className="text-lg font-bold">
              {impactCopy.byRecipient}
            </h2>
            <SimpleBars
              data={summary.by_recipient_type}
              total={summary.total_minor}
              labelFor={(k) => recipientTypeLabel(k, impactCopy.recipientType)}
              currency={summary.currency}
            />
          </section>
          <p className="mt-4 text-sm" data-testid="impact-individuals-line">
            {fill(impactCopy.individualsVsFees, {
              individuals: formatImpactAmount(individuals, summary.currency),
              rest: formatImpactAmount(Math.max(0, rest), summary.currency),
            })}
          </p>
        </>
      ) : null}
      <div className="mt-6 flex flex-col gap-3">
        <HubBtn title={impactCopy.receiptTitle} onClick={onReceipts} />
        <HubBtn title={impactCopy.projects} onClick={onProjects} />
        <HubBtn title={impactCopy.shareTitle} onClick={onShare} />
      </div>
    </div>
  );
}

function Stat({ label, value, estimated }: { label: string; value: string; estimated?: boolean }) {
  return (
    <div className="border-2 border-[#1C2416] bg-white p-4 shadow-[4px_4px_0_#1F4D3A]">
      <p className="text-xs font-bold uppercase text-[#5C6554]">
        {estimated ? `${impactCopy.estimated} · ` : null}
        {label}
      </p>
      <p className="mt-1 font-mono text-xl font-bold text-[#1C2416]">{value}</p>
    </div>
  );
}

function SimpleBars({
  data,
  total,
  labelFor,
  currency,
}: {
  data: Record<string, number>;
  total: number;
  labelFor: (key: string) => string;
  currency: string;
}) {
  const entries = Object.entries(data ?? {})
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    return <p className="mt-2 text-sm text-[#5C6554]">No breakdown yet.</p>;
  }
  return (
    <ul className="mt-3 flex flex-col gap-3" role="list">
      {entries.map(([key, value]) => {
        const pct = total > 0 ? Math.round((value / total) * 100) : 0;
        const label = labelFor(key);
        return (
          <li key={key}>
            <div className="flex justify-between text-sm">
              <span className="font-bold">{label}</span>
              <span className="font-mono">
                {formatImpactAmount(value, currency)} ({pct}%)
              </span>
            </div>
            <div
              className="mt-1 h-3 border-2 border-[#1C2416] bg-[#F6F1E7]"
              role="img"
              aria-label={`${label}: ${formatImpactAmount(value, currency)}, estimated ${pct} percent`}
            >
              <div className="h-full bg-[#1F4D3A]" style={{ width: `${Math.min(100, pct)}%` }} />
            </div>
            <p className="sr-only">
              {label}: {formatImpactAmount(value, currency)}, about {pct} percent of the total.
            </p>
          </li>
        );
      })}
    </ul>
  );
}

function HubBtn({ title, onClick }: { title: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border-2 border-[#1C2416] bg-white p-4 text-left text-sm font-bold shadow-[4px_4px_0_#E2B15A]"
    >
      {title}
    </button>
  );
}

function ProjectsScreen({
  onBack,
  onOpen,
}: {
  onBack: () => void;
  onOpen: (id: string) => void;
}) {
  const [items, setItems] = useState<ImpactProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    listImpactProjects()
      .then((res) => setItems(res.items))
      .catch((err) => setError(actionNotice(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
        ← {impactCopy.back}
      </button>
      <h1 className="mt-3 text-2xl font-bold">{impactCopy.projects}</h1>
      {loading ? <p className="mt-4 text-sm">{impactCopy.loading}</p> : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm">
          {error}
        </p>
      ) : null}
      {!loading && !items.length ? <p className="mt-4 text-sm">{impactCopy.emptyProjects}</p> : null}
      <ul className="mt-4 flex flex-col gap-3">
        {items.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => onOpen(p.id)}
              className="w-full border-2 border-[#1C2416] bg-white p-4 text-left shadow-[4px_4px_0_#1F4D3A]"
            >
              <p className="font-bold text-[#1C2416]">{p.name}</p>
              <p className="mt-1 text-sm text-[#5C6554]">{p.region || p.partner_org}</p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProjectDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const [project, setProject] = useState<ImpactProject | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    listImpactProjects()
      .then((res) => {
        const found = res.items.find((p) => p.id === id) ?? null;
        setProject(found);
        if (!found) setError("Project was not found.");
      })
      .catch((err) => setError(actionNotice(err)));
  }, [id]);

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
  if (!project) return <p className="mt-4 text-sm">{impactCopy.loading}</p>;

  return (
    <div>
      <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
        ← {impactCopy.back}
      </button>
      <h1 className="mt-3 text-2xl font-bold text-[#1C2416]">{project.name}</h1>
      <p className="mt-2 text-sm">{project.description}</p>
      <p className="mt-2 text-xs text-[#5C6554]">
        {[project.partner_org, project.region].filter(Boolean).join(" · ")}
      </p>
      <h2 className="mt-6 text-lg font-bold">{impactCopy.projectUpdates}</h2>
      {!project.updates?.length ? (
        <p className="mt-2 text-sm text-[#5C6554]">No updates yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {project.updates.map((u) => (
            <li key={u.id} className="border-2 border-[#1C2416] bg-white p-3">
              <p className="font-bold">{u.title}</p>
              <p className="mt-1 text-xs text-[#5C6554]">{new Date(u.published_at).toLocaleDateString()}</p>
              {u.body ? <p className="mt-2 text-sm">{u.body}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ShareScreen({ onBack }: { onBack: () => void }) {
  const [summary, setSummary] = useState<ImpactSummary | null>(null);
  const [link, setLink] = useState<ShareLink | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    impactSummary()
      .then(setSummary)
      .catch((err) => setNotice(actionNotice(err)));
  }, []);

  const shareUrl = link
    ? `${typeof window !== "undefined" ? window.location.origin : ""}${link.url_path ?? `/v1/share/${link.token}`}`
    : "";

  return (
    <div>
      <button type="button" onClick={onBack} className="text-sm font-bold uppercase text-[#1F4D3A]">
        ← {impactCopy.back}
      </button>
      <h1 className="mt-3 text-2xl font-bold">{impactCopy.shareTitle}</h1>
      <p className="mt-2 text-sm">{impactCopy.sharePreviewBlurb}</p>
      <div className="mt-4 border-2 border-[#1C2416] bg-[#F6F1E7] p-4" data-testid="share-preview">
        <p className="text-xs font-bold uppercase">{impactCopy.sharePreview}</p>
        {summary ? (
          <>
            <p className="mt-2 font-mono font-bold">
              {formatImpactAmount(summary.total_minor, summary.currency)}
            </p>
            <p className="mt-1 text-sm">People paid: {summary.local_people_paid}</p>
            <p className="mt-1 text-sm">
              Projects: {(summary.project_names ?? []).join(", ") || "—"}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm">{impactCopy.loading}</p>
        )}
      </div>
      {notice ? (
        <p role="status" className="mt-3 text-sm">
          {notice}
        </p>
      ) : null}
      {!link ? (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setPending(true);
            setNotice("");
            createImpactShare({ scope: "summary" })
              .then(setLink)
              .catch((err) => setNotice(actionNotice(err)))
              .finally(() => setPending(false));
          }}
          className="mt-4 h-12 w-full border-2 border-[#1C2416] bg-[#E2B15A] text-sm font-bold uppercase disabled:opacity-60"
        >
          {impactCopy.generateLink}
        </button>
      ) : (
        <div className="mt-4 flex flex-col gap-2">
          <p className="break-all font-mono text-xs">{shareUrl}</p>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(shareUrl).then(() => setNotice("Link copied."));
            }}
            className="h-11 border-2 border-[#1C2416] bg-white text-sm font-bold uppercase"
          >
            {impactCopy.copyLink}
          </button>
          <button
            type="button"
            onClick={() => {
              setPending(true);
              revokeImpactShare(link.id)
                .then(() => {
                  setLink(null);
                  setNotice(impactCopy.shareRevoked);
                })
                .catch((err) => setNotice(actionNotice(err)))
                .finally(() => setPending(false));
            }}
            className="h-11 border-2 border-[#1C2416] bg-[#F6F1E7] text-sm font-bold uppercase"
          >
            {impactCopy.revokeLink}
          </button>
        </div>
      )}
    </div>
  );
}
