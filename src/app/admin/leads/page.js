"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Mail, Phone } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { can } from "@/lib/roles";
import { api, formatDate, rupees, useSiteSettings } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";

const FILTERS = [
  { key: "PAID_REQUESTED", label: "Wants paid plan" },
  { key: "PAID", label: "Paid" },
  { key: "FREE", label: "Free only" },
  { key: "all", label: "All owners" },
];

const isActive = (l) => l.plan === "PAID" && (!l.planExpiresAt || new Date(l.planExpiresAt) > new Date());

/** Paid plans: owners to call about Go Paid, plan activation after payment, and plan history. */
export default function AdminPaidPlansPage() {
  const { user } = useAuth();
  const canActivate = can(user?.role, "subscriptions:edit");
  const canEdit = can(user?.role, "owners:edit");
  const settings = useSiteSettings();
  const fee = settings?.premiumMonthlyPrice ?? 1100;
  const [properties, setProperties] = useState(null);
  const [subs, setSubs] = useState([]);
  const [filter, setFilter] = useState("PAID_REQUESTED");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api("/api/admin/properties")
      .then((d) => setProperties(d.properties))
      .catch((err) => setError(err.message));
    api("/api/admin/subscriptions")
      .then((d) => setSubs(d.subscriptions))
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  const owners = useMemo(() => {
    const map = new Map();
    for (const p of properties || []) {
      if (!p.ownerName || !p.ownerMobile) continue; // seed / admin listings without an owner
      const key = p.ownerId || p.ownerMobile;
      if (!map.has(key)) map.set(key, { key, name: p.ownerName, mobile: p.ownerMobile, email: p.ownerEmail, listings: [] });
      map.get(key).listings.push(p);
    }
    return [...map.values()]
      .map((o) => ({
        ...o,
        declaredPgs: Math.max(0, ...o.listings.map((l) => l.ownerTotalPgs || 0)),
        wantsPaid: o.listings.some((l) => l.plan === "PAID_REQUESTED"),
        latest: Math.max(...o.listings.map((l) => new Date(l.planRequestedAt || l.createdAt).getTime())),
      }))
      .filter((o) => filter === "all" || o.listings.some((l) => l.plan === filter))
      .sort((a, b) => Number(b.wantsPaid) - Number(a.wantsPaid) || b.latest - a.latest);
  }, [properties, filter]);

  const run = async (fn) => {
    setError("");
    try {
      await fn();
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const put = (l, body) => run(() => api(`/api/admin/properties/${l.id}`, { method: "PUT", body }));

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Paid Plans</h1>
      <p className="mt-1 text-sm text-muted">
        Call owners who asked for the paid plan ({rupees(fee)} per property per month). After they pay, activate the plan here — it
        runs 30 days per month paid and goes back to Free by itself when it ends.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" onClick={() => setFilter(f.key)} className={`chip ${filter === f.key ? "chip-active" : ""}`}>
            {f.label}
          </button>
        ))}
      </div>
      {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

      {properties === null ? (
        <p className="mt-8 text-muted">Loading...</p>
      ) : owners.length === 0 ? (
        <p className="mt-8 text-muted">No owners here.</p>
      ) : (
        <div className="mt-6 space-y-4">
          {owners.map((o) => (
            <section key={o.key} className="card overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-surface px-4 py-3">
                <div>
                  <p className="font-bold text-ink">{o.name}</p>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <a href={`tel:+91${o.mobile}`} className="link">
                      <Phone className="h-3.5 w-3.5" /> +91 {o.mobile}
                    </a>
                    {o.email && (
                      <a href={`mailto:${o.email}`} className="link">
                        <Mail className="h-3.5 w-3.5" /> {o.email}
                      </a>
                    )}
                  </div>
                </div>
                <p className="text-right text-xs text-muted">
                  Listed <span className="font-bold text-ink">{o.listings.length}</span>
                  {o.declaredPgs > 0 && (
                    <>
                      {" "}· runs <span className="font-bold text-ink">{o.declaredPgs}</span> PGs
                    </>
                  )}
                  <br />
                  Potential: <span className="font-bold text-ink">{rupees(Math.max(o.declaredPgs, o.listings.length) * fee)}</span>/month
                </p>
              </div>
              <ul className="divide-y divide-line">
                {o.listings.map((l) => (
                  <PlanRow key={l.id} listing={l} fee={fee} canActivate={canActivate} canEdit={canEdit} onPut={put} onRun={run} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {subs.length > 0 && (
        <section className="mt-10">
          <h2 className="text-lg font-bold text-ink">Plan history</h2>
          <div className="card mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line bg-surface text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2">Property</th>
                  <th className="px-4 py-2">Period</th>
                  <th className="px-4 py-2">Amount</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id} className="border-b border-line last:border-0">
                    <td className="px-4 py-2">
                      {s.property.title}
                      <span className="block text-xs text-muted">{s.property.ownerName}</span>
                    </td>
                    <td className="px-4 py-2">
                      {formatDate(s.startsAt)} – {formatDate(s.endsAt)}
                    </td>
                    <td className="px-4 py-2">
                      {rupees(s.amount)}
                      {s.payments[0] && <span className="block text-xs text-muted">{s.payments[0].method} {s.payments[0].reference || ""}</span>}
                    </td>
                    <td className="px-4 py-2 text-xs font-bold">{s.status}</td>
                    <td className="px-4 py-2 text-right">
                      {canActivate && s.status === "ACTIVE" && (
                        <button
                          type="button"
                          className="text-xs font-semibold text-danger"
                          onClick={async () =>
                            (await confirmAction({
                              title: "Cancel this plan period?",
                              message: "The listing goes back to Free if no other paid period covers it. Recorded payments stay in the history.",
                              details: [["Property", s.property.title], ["Period", `${formatDate(s.startsAt)} – ${formatDate(s.endsAt)}`]],
                              confirmLabel: "Cancel plan",
                              cancelLabel: "Keep it",
                              tone: "danger",
                            })) && onCancel(s)
                          }
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );

  function onCancel(s) {
    run(() => api(`/api/admin/subscriptions/${s.id}`, { method: "PATCH", body: { action: "cancel" } }));
  }
}

function PlanRow({ listing: l, fee, canActivate, canEdit, onPut, onRun }) {
  const [open, setOpen] = useState(false);
  const [months, setMonths] = useState(1);
  const [amount, setAmount] = useState(String(fee));
  const [method, setMethod] = useState("UPI");
  const [reference, setReference] = useState("");
  const active = isActive(l);

  const activate = async (e) => {
    e.preventDefault();
    const ok = await confirmAction({
      title: active ? "Extend the paid plan?" : "Activate the paid plan?",
      message: "Only do this after the payment has reached us. The owner can see filled / vacant beds straight away.",
      details: [
        ["Property", l.title],
        ["Months", String(months)],
        ["Amount received", rupees(amount)],
        ["Paid by", `${method}${reference ? ` · ${reference}` : ""}`],
      ],
      confirmLabel: active ? "Extend plan" : "Activate plan",
    });
    if (!ok) return;
    onRun(() =>
      api("/api/admin/subscriptions", { method: "POST", body: { propertyId: l.id, months, amount, method, reference } })
    ).then(() => setOpen(false));
  };

  return (
    <li className="px-4 py-3">
      <div className="grid gap-3 lg:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold text-ink">{l.title}</p>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                active ? "bg-success/10 text-success" : l.plan === "PAID_REQUESTED" ? "bg-brand-soft text-brand-dark" : "bg-surface text-muted"
              }`}
            >
              {active ? `Paid till ${formatDate(l.planExpiresAt)}` : l.plan === "PAID_REQUESTED" ? `Wants paid · asked ${formatDate(l.planRequestedAt)}` : "Free"}
            </span>
            <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-muted">{l.status === "PUBLISHED" ? "Live" : l.status.toLowerCase()}</span>
          </div>
          <p className="mt-0.5 text-xs text-muted">{[l.address, l.locality, l.city].filter(Boolean).join(", ")}</p>
          {l.totalBeds ? (
            <p className="mt-1 text-xs text-ink">
              {l.totalRooms ? `${l.totalRooms} rooms · ` : ""}
              {l.totalBeds} beds
              {active && (
                <>
                  {" "}· vacant now:{" "}
                  <input
                    type="number"
                    min={0}
                    max={l.totalBeds}
                    defaultValue={l.availableBeds ?? ""}
                    disabled={!canEdit}
                    onBlur={(e) => e.target.value !== "" && Number(e.target.value) !== l.availableBeds && onPut(l, { availableBeds: Number(e.target.value) })}
                    className="input inline-block h-7 w-20 px-2 text-xs"
                    aria-label="Vacant beds"
                  />
                </>
              )}
            </p>
          ) : null}
          <div className="mt-2 flex flex-wrap gap-3 text-xs font-semibold">
            {l.status === "PUBLISHED" && (
              <Link href={`/property/${l.slug}`} target="_blank" className="text-brand">
                View
              </Link>
            )}
            {canActivate && (
              <button type="button" className="text-brand" onClick={() => setOpen(!open)}>
                {active ? "Extend plan" : "Activate paid plan"}
              </button>
            )}
            {canEdit && l.plan === "PAID_REQUESTED" && (
              <button type="button" className="text-muted" onClick={async () =>
                  (await confirmAction({
                    title: "Mark as not interested?",
                    message: `"${l.title}" leaves the paid-plan call list and stays on the Free plan.`,
                    confirmLabel: "Not interested",
                  })) && onPut(l, { plan: "FREE" })
                }>
                Not interested
              </button>
            )}
          </div>
        </div>
        <textarea
          key={l.salesNote || ""}
          defaultValue={l.salesNote || ""}
          disabled={!canEdit}
          onBlur={(e) => e.target.value !== (l.salesNote || "") && onPut(l, { salesNote: e.target.value })}
          rows={2}
          placeholder="Sales notes (saved when you click away)"
          className="input text-sm"
        />
      </div>
      {open && (
        <form onSubmit={activate} className="mt-3 flex flex-wrap items-end gap-2 rounded-lg bg-surface p-3">
          <label className="block">
            <span className="text-[11px] font-semibold text-muted">Months</span>
            <select
              value={months}
              onChange={(e) => {
                setMonths(Number(e.target.value));
                setAmount(String(fee * Number(e.target.value)));
              }}
              className="input mt-1 h-9 w-24 text-sm"
            >
              {[1, 2, 3, 6, 12].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-muted">Amount received (₹)</span>
            <input type="number" min={0} required value={amount} onChange={(e) => setAmount(e.target.value)} className="input mt-1 h-9 w-32 text-sm" />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-muted">Paid by</span>
            <select value={method} onChange={(e) => setMethod(e.target.value)} className="input mt-1 h-9 text-sm">
              {["UPI", "CASH", "BANK", "CHEQUE", "ONLINE"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
          <label className="block min-w-40 flex-1">
            <span className="text-[11px] font-semibold text-muted">Reference / UTR</span>
            <input value={reference} onChange={(e) => setReference(e.target.value)} className="input mt-1 h-9 text-sm" placeholder="Optional" />
          </label>
          <button type="submit" className="btn btn-primary btn-sm h-9">
            Activate
          </button>
        </form>
      )}
    </li>
  );
}
