"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { api, formatDate } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";
import { isSuperAdmin } from "@/lib/roles";

const ACTION_LABEL = {
  APPROVE_LISTING: "Approve listing",
  REJECT_LISTING: "Reject listing",
  DELETE_LISTING: "Delete listing",
};

const STATUS_STYLE = {
  PENDING: "bg-brand-soft text-brand-dark",
  APPROVED: "bg-success/10 text-success",
  DECLINED: "bg-danger/10 text-danger",
};

/** Super Admin: confirm or decline what Managers and Secondary Admins asked for. Others see their own requests. */
export default function ApprovalsPage() {
  const { user } = useAuth();
  const isSuper = isSuperAdmin(user?.role);
  const [requests, setRequests] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api("/api/admin/approvals")
      .then((d) => setRequests(d.requests))
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const decide = async (r, decision) => {
    const approve = decision === "approve";
    const v = await confirmAction({
      title: approve ? `${ACTION_LABEL[r.action]}?` : "Decline this request?",
      message: approve
        ? `"${r.propertyTitle}": ${r.action === "DELETE_LISTING" ? "it will be deleted for good." : r.action === "APPROVE_LISTING" ? "it goes live and the owner gets the email." : "it is rejected and the owner sees the reason."}`
        : `"${r.propertyTitle}" stays as it is. ${r.requestedByName || "The requester"} will see it was declined.`,
      fields: [{ name: "note", label: "Note (optional)", type: "textarea", placeholder: "Anything the team should know" }],
      confirmLabel: approve ? "Approve" : "Decline",
      tone: approve && r.action !== "DELETE_LISTING" ? "default" : "danger",
    });
    if (v === null) return;
    setBusy(r.id);
    setError("");
    try {
      await api(`/api/admin/approvals/${r.id}`, { method: "PATCH", body: { decision, note: v.note || undefined } });
      load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  const pending = (requests || []).filter((r) => r.status === "PENDING");
  const done = (requests || []).filter((r) => r.status !== "PENDING");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-ink">{isSuper ? "Approvals" : "My requests"}</h1>
        <p className="mt-1 text-sm text-muted">
          {isSuper
            ? "Managers and Secondary Admins ask here before a listing is approved, rejected or deleted."
            : "Requests you sent to the Super Admin and what they decided."}
        </p>
      </div>
      {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      {requests === null ? (
        <p className="text-muted">Loading...</p>
      ) : (
        <>
          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Waiting ({pending.length})</h2>
            {pending.length === 0 ? (
              <p className="text-sm text-muted">Nothing waiting.</p>
            ) : (
              <div className="space-y-3">
                {pending.map((r) => (
                  <div key={r.id} className="card flex flex-wrap items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-ink">
                        {ACTION_LABEL[r.action]}: {r.propertyTitle}
                      </p>
                      <p className="text-xs text-muted">
                        Asked by {r.requestedByName || "staff"} ({r.requestedByRole?.replace(/_/g, " ").toLowerCase()}) · {formatDate(r.createdAt, true)}
                      </p>
                      {r.reason && <p className="mt-1 text-xs text-danger">Reason for owner: {r.reason}</p>}
                    </div>
                    {isSuper ? (
                      <div className="flex items-center gap-4 text-sm font-semibold">
                        {busy === r.id && <Loader2 className="h-4 w-4 animate-spin text-brand" />}
                        <button type="button" disabled={!!busy} onClick={() => decide(r, "approve")} className="inline-flex items-center gap-1 text-success">
                          <Check className="h-4 w-4" /> Approve
                        </button>
                        <button type="button" disabled={!!busy} onClick={() => decide(r, "decline")} className="inline-flex items-center gap-1 text-danger">
                          <X className="h-4 w-4" /> Decline
                        </button>
                      </div>
                    ) : (
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE.PENDING}`}>Waiting for Super Admin</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {done.length > 0 && (
            <section>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Decided</h2>
              <div className="space-y-2">
                {done.map((r) => (
                  <div key={r.id} className="card flex flex-wrap items-center gap-3 p-3 text-sm">
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${STATUS_STYLE[r.status]}`}>{r.status === "APPROVED" ? "Approved" : "Declined"}</span>
                    <span className="min-w-0 flex-1 text-ink">
                      {ACTION_LABEL[r.action]}: {r.propertyTitle}
                      <span className="block text-xs text-muted">
                        {r.requestedByName} · decided by {r.decidedByName} · {formatDate(r.decidedAt, true)}
                        {r.decisionNote ? ` · "${r.decisionNote}"` : ""}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
