"use client";

import { useCallback, useEffect, useState } from "react";
import { api, formatDate } from "@/lib/client-api";

const ACTION_LABELS = {
  "listing.created": "added a listing",
  "listing.edited": "edited a listing",
  "listing.updated": "updated a listing",
  "listing.approved": "approved a listing",
  "listing.rejected": "rejected a listing",
  "listing.delisted": "de-listed a listing",
  "listing.relisted": "re-listed a listing",
  "listing.deleted": "deleted a listing",
  "plan.requested": "asked for the paid plan",
  "plan.activated": "activated a paid plan",
  "plan.cancelled": "cancelled a paid plan",
  "plan.expired": "expired paid plans",
  "occupancy.updated": "updated vacant beds",
  "owner.verified": "verified an owner",
  "owner.unverified": "removed owner verification",
  "owner.blocked": "blocked an owner",
  "owner.unblocked": "unblocked an owner",
  "staff.created": "added a team member",
  "staff.updated": "changed a team member",
  "lead.updated": "updated a lead",
  "visit.scheduled": "scheduled a visit",
  "visit.updated": "updated a visit",
  "booking.created": "added a booking",
  "booking.updated": "updated a booking",
  "booking.payment": "recorded a commission payment",
  "settings.updated": "changed settings",
  "import.saved": "imported listings",
};

function describe(details) {
  if (!details || typeof details !== "object") return "";
  return Object.entries(details)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : v}`)
    .join(" · ");
}

/** Who changed what, newest first. */
export default function AdminActivityPage() {
  const [logs, setLogs] = useState(null);
  const [more, setMore] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    (before) =>
      api(`/api/admin/activity${before ? `?before=${encodeURIComponent(before)}` : ""}`)
        .then((d) => {
          setLogs((prev) => (before ? [...(prev || []), ...d.logs] : d.logs));
          setMore(d.logs.length === 100);
        })
        .catch((err) => setError(err.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Activity Log</h1>
      <p className="mt-1 text-sm text-muted">Every change made by owners and the team.</p>
      {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      {!logs ? (
        <p className="mt-8 text-muted">Loading...</p>
      ) : logs.length === 0 ? (
        <p className="mt-8 text-muted">Nothing yet.</p>
      ) : (
        <>
          <ul className="card mt-6 divide-y divide-line">
            {logs.map((l) => (
              <li key={l.id} className="px-4 py-3 text-sm">
                <p className="text-ink">
                  <span className="font-semibold">{l.actorName || "Someone"}</span> {ACTION_LABELS[l.action] || l.action}
                  <span className="text-xs text-muted"> · {formatDate(l.createdAt, true)}</span>
                </p>
                {l.details && <p className="mt-0.5 break-words text-xs text-muted">{describe(l.details)}</p>}
              </li>
            ))}
          </ul>
          {more && (
            <button type="button" onClick={() => load(logs[logs.length - 1].createdAt)} className="btn btn-outline btn-sm mt-4">
              Load older
            </button>
          )}
        </>
      )}
    </div>
  );
}
