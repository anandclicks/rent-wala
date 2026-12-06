"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarPlus, Loader2, Mail, Phone, ReceiptIndianRupee, Search } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { can } from "@/lib/roles";
import { api, formatDate, rupees } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";

const LEAD_STATUSES = [
  ["NEW", "New"],
  ["CALLED", "Called"],
  ["VISITED", "Visited"],
  ["BOOKED", "Booked"],
  ["CLOSED", "Closed"],
  ["LOST", "Lost"],
];

const STATUS_TONE = {
  NEW: "bg-brand-soft text-brand-dark",
  CALLED: "bg-surface text-ink ring-1 ring-line",
  VISITED: "bg-surface text-ink ring-1 ring-line",
  BOOKED: "bg-success/10 text-success",
  CLOSED: "bg-success/10 text-success",
  LOST: "bg-danger/10 text-danger",
};

const VISIT_LABEL = { SCHEDULED: "Scheduled", DONE: "Done", CANCELLED: "Cancelled", NO_SHOW: "No show" };

/** datetime-local value for tomorrow 11:00, as a sensible default for a new visit. */
function tomorrowAt11() {
  const d = new Date(Date.now() + 86_400_000);
  d.setHours(11, 0, 0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function LeadsInner() {
  const { user } = useAuth();
  const role = user?.role;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const status = params.get("status") || "";
  const assigned = params.get("assigned") || "";
  const [q, setQ] = useState(params.get("q") || "");
  const [data, setData] = useState(null);
  const [staff, setStaff] = useState([]);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    const qs = new URLSearchParams();
    for (const k of ["status", "assigned", "q"]) if (params.get(k)) qs.set(k, params.get(k));
    api(`/api/admin/inquiries?${qs}`)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [params]);

  useEffect(load, [load]);
  useEffect(() => {
    if (can(role, "leads:assign")) api("/api/admin/staff").then((d) => setStaff(d.staff)).catch(() => {});
  }, [role]);

  const go = (next) => {
    const qs = new URLSearchParams({ status, assigned, q: params.get("q") || "", ...next });
    [...qs.keys()].forEach((k) => !qs.get(k) && qs.delete(k));
    setData(null);
    router.replace(`${pathname}?${qs}`);
  };

  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0;

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Customer Leads</h1>
      <p className="mt-1 text-sm text-muted">
        Enquiries from the site. Move each lead along: New → Called → Visited → Booked → Closed.
        {!can(role, "leads:all") && " You see the leads assigned to you."}
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => go({ status: "" })} className={`chip ${!status ? "chip-active" : ""}`}>
          All ({total})
        </button>
        {LEAD_STATUSES.map(([key, label]) => (
          <button key={key} type="button" onClick={() => go({ status: key })} className={`chip ${status === key ? "chip-active" : ""}`}>
            {label} ({data?.counts[key] || 0})
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {can(role, "leads:all") && (
          <select value={assigned} onChange={(e) => go({ assigned: e.target.value })} className="input h-10 w-auto text-sm" aria-label="Assigned to">
            <option value="">Anyone</option>
            <option value="me">Assigned to me</option>
            <option value="none">Not assigned</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go({ q });
          }}
          className="relative w-full sm:w-72"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, mobile, property" className="input h-10 pl-9 text-sm" />
        </form>
      </div>

      {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

      {!data ? (
        <p className="mt-8 text-muted">Loading...</p>
      ) : data.inquiries.length === 0 ? (
        <p className="mt-8 text-muted">No leads here.</p>
      ) : (
        <div className="mt-6 space-y-4">
          {data.inquiries.map((lead) => (
            <LeadCard key={lead.id} lead={lead} role={role} staff={staff} onChange={load} />
          ))}
        </div>
      )}
    </div>
  );
}

function LeadCard({ lead, role, staff, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(""); // "" | visit | booking
  const editable = can(role, "leads:edit");

  const run = async (fn) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      setPanel("");
      onChange();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const patch = (body) => run(() => api(`/api/admin/inquiries/${lead.id}`, { method: "PATCH", body }));

  return (
    <section className="card overflow-hidden">
      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_260px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-bold text-ink">{lead.name}</p>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[lead.status]}`}>{lead.status}</span>
            <span className="text-xs text-muted">{formatDate(lead.createdAt, true)}</span>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <a href={`tel:+91${lead.mobile}`} className="link">
              <Phone className="h-3.5 w-3.5" /> +91 {lead.mobile}
            </a>
            {lead.email && (
              <a href={`mailto:${lead.email}`} className="link">
                <Mail className="h-3.5 w-3.5" /> {lead.email}
              </a>
            )}
          </div>
          {lead.message && <p className="mt-2 text-sm text-ink">&ldquo;{lead.message}&rdquo;</p>}
          <p className="mt-2 text-xs text-muted">
            For{" "}
            <Link href={`/property/${lead.property.slug}`} target="_blank" className="font-semibold text-brand">
              {lead.property.title}
            </Link>{" "}
            · {lead.property.locality}, {lead.property.city}
            {lead.property.ownerName && ` · Owner ${lead.property.ownerName} ${lead.property.ownerMobile || ""}`}
            {lead.property.plan === "PAID" && " · Paid plan"}
          </p>

          {(lead.visits.length > 0 || lead.bookings.length > 0) && (
            <ul className="mt-3 space-y-1 text-xs">
              {lead.visits.map((v) => (
                <li key={v.id} className="text-ink">
                  Visit {formatDate(v.scheduledAt, true)} · {VISIT_LABEL[v.status]}
                  {v.assignedTo && ` · ${v.assignedTo.name}`}
                  {v.notes && <span className="text-muted"> — {v.notes}</span>}
                </li>
              ))}
              {lead.bookings.map((b) => (
                <li key={b.id} className="text-ink">
                  Booking {rupees(b.amount)} · {b.status.toLowerCase()} · commission {b.commissionPercent}% = {rupees(b.commissionAmount)}
                </li>
              ))}
            </ul>
          )}

          {editable && (
            <div className="mt-3 flex flex-wrap gap-3 text-sm font-semibold">
              {can(role, "visits:edit") && (
                <button type="button" className="link" onClick={() => setPanel(panel === "visit" ? "" : "visit")}>
                  <CalendarPlus className="h-4 w-4" /> Schedule visit
                </button>
              )}
              {can(role, "bookings:edit") && (
                <button type="button" className="link" onClick={() => setPanel(panel === "booking" ? "" : "booking")}>
                  <ReceiptIndianRupee className="h-4 w-4" /> Add booking
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <select
            value={lead.status}
            disabled={!editable || busy}
            onChange={async (e) => {
              const status = e.target.value;
              if (
                ["LOST", "CLOSED"].includes(status) &&
                !(await confirmAction({
                  title: status === "LOST" ? "Mark this lead as lost?" : "Close this lead?",
                  message: `${lead.name}'s lead moves out of the active pipeline.`,
                  confirmLabel: status === "LOST" ? "Mark lost" : "Close lead",
                  tone: status === "LOST" ? "danger" : "primary",
                }))
              )
                return;
              patch({ status });
            }}
            className="input h-9 text-sm"
            aria-label="Lead status"
          >
            {LEAD_STATUSES.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          {can(role, "leads:assign") ? (
            <select
              value={lead.assignedToId || ""}
              disabled={busy}
              onChange={(e) => patch({ assignedToId: e.target.value || null })}
              className="input h-9 text-sm"
              aria-label="Assigned to"
            >
              <option value="">Not assigned</option>
              {staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-xs text-muted">Assigned to: {lead.assignedTo?.name || "nobody"}</p>
          )}
          <textarea
            key={lead.notes || ""}
            defaultValue={lead.notes || ""}
            disabled={!editable}
            onBlur={(e) => e.target.value !== (lead.notes || "") && patch({ notes: e.target.value })}
            rows={3}
            placeholder="Notes (saved when you click away)"
            className="input text-sm"
          />
          {busy && <Loader2 className="h-4 w-4 animate-spin text-brand" />}
        </div>
      </div>

      {panel === "visit" && (
        <VisitForm
          lead={lead}
          staff={can(role, "leads:assign") ? staff : []}
          busy={busy}
          onSubmit={(body) => run(() => api("/api/admin/visits", { method: "POST", body }))}
        />
      )}
      {panel === "booking" && (
        <BookingForm busy={busy} onSubmit={(body) => run(() => api("/api/admin/bookings", { method: "POST", body: { inquiryId: lead.id, ...body } }))} />
      )}
      {error && <p className="border-t border-line bg-danger/10 px-4 py-2 text-sm text-danger">{error}</p>}
    </section>
  );
}

function VisitForm({ lead, staff, busy, onSubmit }) {
  const [at, setAt] = useState(tomorrowAt11);
  const [who, setWho] = useState(lead.assignedToId || "");
  const [notes, setNotes] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ inquiryId: lead.id, scheduledAt: new Date(at).toISOString(), assignedToId: who || undefined, notes });
      }}
      className="flex flex-wrap items-end gap-2 border-t border-line bg-surface px-4 py-3"
    >
      <label className="block">
        <span className="text-[11px] font-semibold text-muted">Date and time</span>
        <input type="datetime-local" required value={at} onChange={(e) => setAt(e.target.value)} className="input mt-1 h-9 text-sm" />
      </label>
      {staff.length > 0 && (
        <label className="block">
          <span className="text-[11px] font-semibold text-muted">Who visits</span>
          <select value={who} onChange={(e) => setWho(e.target.value)} className="input mt-1 h-9 text-sm">
            <option value="">Me</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block min-w-48 flex-1">
        <span className="text-[11px] font-semibold text-muted">Notes</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} className="input mt-1 h-9 text-sm" placeholder="Optional" />
      </label>
      <button type="submit" disabled={busy} className="btn btn-primary btn-sm h-9">
        Schedule
      </button>
    </form>
  );
}

function BookingForm({ busy, onSubmit }) {
  const [amount, setAmount] = useState("");
  const [percent, setPercent] = useState("");
  const [notes, setNotes] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ amount, ...(percent !== "" ? { commissionPercent: percent } : {}), notes });
      }}
      className="flex flex-wrap items-end gap-2 border-t border-line bg-surface px-4 py-3"
    >
      <label className="block">
        <span className="text-[11px] font-semibold text-muted">Booking amount (₹)</span>
        <input type="number" min={1} required value={amount} onChange={(e) => setAmount(e.target.value)} className="input mt-1 h-9 w-36 text-sm" placeholder="e.g. monthly rent" />
      </label>
      <label className="block">
        <span className="text-[11px] font-semibold text-muted">Commission %</span>
        <input type="number" min={0} max={100} step="0.5" value={percent} onChange={(e) => setPercent(e.target.value)} className="input mt-1 h-9 w-28 text-sm" placeholder="Default" />
      </label>
      <label className="block min-w-48 flex-1">
        <span className="text-[11px] font-semibold text-muted">Notes</span>
        <input value={notes} onChange={(e) => setNotes(e.target.value)} className="input mt-1 h-9 text-sm" placeholder="Optional" />
      </label>
      <button type="submit" disabled={busy} className="btn btn-primary btn-sm h-9">
        Save booking
      </button>
    </form>
  );
}

export default function AdminInquiriesPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <LeadsInner />
    </Suspense>
  );
}
