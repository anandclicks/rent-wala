"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MapPin, Phone } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { can } from "@/lib/roles";
import { api, formatDate } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";

const SCOPES = [
  ["upcoming", "Upcoming"],
  ["past", "Past"],
  ["all", "All"],
];
const STATUSES = [
  ["SCHEDULED", "Scheduled"],
  ["DONE", "Done"],
  ["NO_SHOW", "No show"],
  ["CANCELLED", "Cancelled"],
];

/** Property visits: who visits where and when, and how it went. */
export default function AdminVisitsPage() {
  const { user } = useAuth();
  const editable = can(user?.role, "visits:edit");
  const [scope, setScope] = useState("upcoming");
  const [visits, setVisits] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api(`/api/admin/visits?scope=${scope}`)
      .then((d) => setVisits(d.visits))
      .catch((err) => setError(err.message));
  }, [scope]);
  useEffect(load, [load]);

  const patch = async (v, body) => {
    setError("");
    try {
      await api(`/api/admin/visits/${v.id}`, { method: "PATCH", body });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Visits</h1>
      <p className="mt-1 text-sm text-muted">Schedule visits from a lead (Customer Leads → Schedule visit). Marking a visit done moves the lead to Visited.</p>
      <div className="mt-4 flex gap-2">
        {SCOPES.map(([key, label]) => (
          <button key={key} type="button" onClick={() => { setVisits(null); setScope(key); }} className={`chip ${scope === key ? "chip-active" : ""}`}>
            {label}
          </button>
        ))}
      </div>
      {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      {!visits ? (
        <p className="mt-8 text-muted">Loading...</p>
      ) : visits.length === 0 ? (
        <p className="mt-8 text-muted">No visits here.</p>
      ) : (
        <div className="mt-6 space-y-3">
          {visits.map((v) => (
            <div key={v.id} className="card grid gap-3 p-4 md:grid-cols-[1fr_220px]">
              <div className="min-w-0">
                <p className="font-bold text-ink">{formatDate(v.scheduledAt, true)}</p>
                <p className="mt-0.5 text-sm text-ink">
                  <Link href={`/property/${v.property.slug}`} target="_blank" className="font-semibold text-brand">
                    {v.property.title}
                  </Link>
                </p>
                <p className="flex items-center gap-1 text-xs text-muted">
                  <MapPin className="h-3.5 w-3.5" /> {[v.property.address, v.property.locality, v.property.city].filter(Boolean).join(", ")}
                </p>
                <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-muted">
                  {v.inquiry && (
                    <a href={`tel:+91${v.inquiry.mobile}`} className="link">
                      <Phone className="h-3 w-3" /> Customer {v.inquiry.name} · {v.inquiry.mobile}
                    </a>
                  )}
                  {v.property.ownerMobile && (
                    <a href={`tel:+91${v.property.ownerMobile}`} className="link">
                      <Phone className="h-3 w-3" /> Owner {v.property.ownerName} · {v.property.ownerMobile}
                    </a>
                  )}
                </div>
                <p className="mt-1 text-xs text-muted">Visit by: {v.assignedTo?.name || "—"}</p>
              </div>
              <div className="space-y-2">
                <select value={v.status} disabled={!editable} onChange={async (e) => {
                    const status = e.target.value;
                    if (
                      status === "CANCELLED" &&
                      !(await confirmAction({
                        title: "Cancel this visit?",
                        message: `The visit to ${v.property.title} is marked as cancelled.`,
                        confirmLabel: "Cancel visit",
                        cancelLabel: "Keep it",
                        tone: "danger",
                      }))
                    )
                      return;
                    patch(v, { status });
                  }} className="input h-9 text-sm" aria-label="Visit status">
                  {STATUSES.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
                <textarea
                  key={v.notes || ""}
                  defaultValue={v.notes || ""}
                  disabled={!editable}
                  onBlur={(e) => e.target.value !== (v.notes || "") && patch(v, { notes: e.target.value })}
                  rows={2}
                  placeholder="How did it go?"
                  className="input text-sm"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
