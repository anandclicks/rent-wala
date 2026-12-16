"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, Loader2, Search, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { api, formatDate, rupees } from "@/lib/client-api";
import { can, isSuperAdmin } from "@/lib/roles";
import { confirmAction } from "@/components/ConfirmDialog";

const FILTERS = [
  { key: "review", label: "Needs review" },
  { key: "PUBLISHED", label: "Live" },
  { key: "REJECTED", label: "Rejected" },
  { key: "DELISTED", label: "De-listed" },
  { key: "DRAFT", label: "Draft" },
  { key: "", label: "All" },
];

const STATUS_STYLE = {
  PUBLISHED: ["Live", "bg-success/10 text-success"],
  PENDING: ["Waiting for approval", "bg-brand-soft text-brand-dark"],
  REJECTED: ["Rejected", "bg-danger/10 text-danger"],
  DELISTED: ["De-listed", "bg-surface text-muted ring-1 ring-line"],
  DRAFT: ["Draft", "bg-surface text-muted ring-1 ring-line"],
};

const PLAN_STYLE = {
  PAID: ["Paid", "bg-success/10 text-success"],
  PAID_REQUESTED: ["Wants paid", "bg-brand-soft text-brand-dark"],
};

function statusChip(p) {
  // Owner drafts from before approvals existed are waiting for review too.
  const key = p.status === "DRAFT" && p.ownerName ? "PENDING" : p.status;
  const [label, cls] = STATUS_STYLE[key] || [p.status, "bg-surface text-muted"];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>;
}

function ListingsInner() {
  const { user } = useAuth();
  const role = user?.role;
  const isAdmin = isSuperAdmin(role);
  // Super and Secondary Admin act at once; a Manager's approve / reject goes to the Super Admin.
  const canReview = isAdmin || can(role, "listings:review") || can(role, "listings:review_request");
  const asRequest = !isAdmin && !can(role, "listings:review") && can(role, "listings:review_request");
  const canDelete = isAdmin || can(role, "listings:delete_request");
  const canAdd = can(role, "listings:add");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const status = params.get("status") ?? "review";
  const [q, setQ] = useState(params.get("q") || "");
  const [properties, setProperties] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => {
    const qs = new URLSearchParams({ status, ...(params.get("q") ? { q: params.get("q") } : {}) });
    api(`/api/admin/properties?${qs}`)
      .then((d) => setProperties(d.properties))
      .catch((err) => setError(err.message));
  }, [status, params]);

  useEffect(load, [load]);

  const go = (next) => {
    const qs = new URLSearchParams({ status, q: params.get("q") || "", ...next });
    [...qs.keys()].forEach((k) => !qs.get(k) && k !== "status" && qs.delete(k));
    setProperties(null);
    router.replace(`${pathname}?${qs}`);
  };

  const run = async (id, fn) => {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      const res = await fn();
      if (res?.pending) setNotice(res.message || "Sent to the Super Admin for approval.");
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  };

  const approve = async (p) => {
    const ok = await confirmAction({
      title: asRequest ? "Ask the Super Admin to approve?" : "Approve and put live?",
      message: asRequest
        ? `"${p.title}" goes live only after the Super Admin confirms your request.`
        : `"${p.title}" goes live on the site now${p.ownerEmail ? " and the owner gets an email" : ""}.`,
      confirmLabel: asRequest ? "Send request" : "Approve",
    });
    if (ok) run(p.id, () => api(`/api/admin/properties/${p.id}/review`, { method: "POST", body: { action: "approve" } }));
  };
  const reject = async (p) => {
    const v = await confirmAction({
      title: asRequest ? "Ask the Super Admin to reject?" : "Reject this listing?",
      message: asRequest
        ? `"${p.title}" is rejected only after the Super Admin confirms your request.`
        : `"${p.title}" stays off the site. The owner sees your reason and can edit and send it again.`,
      fields: [{ name: "reason", label: "Reason for the owner", type: "textarea", required: true, defaultValue: p.rejectionReason || "", placeholder: "e.g. Photos are blurry, please add clear room photos" }],
      confirmLabel: "Reject",
      tone: "danger",
    });
    if (v?.reason) run(p.id, () => api(`/api/admin/properties/${p.id}/review`, { method: "POST", body: { action: "reject", reason: v.reason } }));
  };
  const unpublish = async (p) => {
    const ok = await confirmAction({
      title: "Take this listing off the site?",
      message: `"${p.title}" is hidden from customers until it is published again.`,
      confirmLabel: "Unpublish",
      tone: "danger",
    });
    if (ok) run(p.id, () => api(`/api/admin/properties/${p.id}`, { method: "PUT", body: { status: "DELISTED" } }));
  };
  const remove = async (p) => {
    const ok = await confirmAction({
      title: isAdmin ? "Delete this listing for good?" : "Ask the Super Admin to delete?",
      message: isAdmin
        ? `"${p.title}" and its leads, visits and bookings are deleted. This cannot be undone.`
        : `"${p.title}" is deleted only after the Super Admin confirms your request.`,
      confirmLabel: isAdmin ? "Delete for good" : "Send request",
      tone: "danger",
    });
    if (ok) run(p.id, () => api(`/api/admin/properties/${p.id}`, { method: "DELETE" }));
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-ink">Listings</h1>
        {canAdd && (
          <Link href="/admin/properties/new" className="btn btn-primary">
            + Add Listing
          </Link>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f.key || "all"} type="button" onClick={() => go({ status: f.key })} className={`chip ${status === f.key ? "chip-active" : ""}`}>
            {f.label}
          </button>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go({ q });
          }}
          className="relative ml-auto w-full sm:w-64"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search title, area, owner" className="input h-10 pl-9 text-sm" />
        </form>
      </div>

      {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      {notice && <p className="mt-4 rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success">{notice}</p>}

      {properties === null ? (
        <p className="mt-8 text-muted">Loading...</p>
      ) : properties.length === 0 ? (
        <p className="mt-8 text-muted">{status === "review" ? "Nothing waiting for review." : "No listings here."}</p>
      ) : (
        <div className="mt-6 space-y-3">
          {properties.map((p) => {
            const plan = PLAN_STYLE[p.plan];
            const waiting = p.status === "PENDING" || (p.status === "DRAFT" && p.ownerName);
            return (
              <div key={p.id} className="card flex flex-col gap-4 p-4 sm:flex-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.images?.[0] || "/logo-brand-v3.png"} alt="" className="h-24 w-full shrink-0 rounded-lg bg-surface object-cover sm:w-36" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-ink">{p.title}</p>
                    {statusChip(p)}
                    {plan && <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${plan[1]}`}>{plan[0]}</span>}
                    {p.source === "import" && <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-muted ring-1 ring-line">Imported</span>}
                    {p.featured && <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand-dark">Featured</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    <span className="capitalize">{p.category.replace(/_/g, " ").toLowerCase()}</span> · {p.listingType} ·{" "}
                    {[p.address, p.locality, p.city, p.pincode].filter(Boolean).join(", ")}
                  </p>
                  <p className="mt-0.5 text-sm text-ink">
                    {rupees(p.price)}
                    {p.totalBeds ? ` · ${p.totalRooms ? `${p.totalRooms} rooms · ` : ""}${p.totalBeds} beds` : ""} · {p.images?.length || 0} photos ·{" "}
                    {p._count?.inquiries || 0} leads · {formatDate(p.createdAt)}
                  </p>
                  {p.ownerName && (
                    <p className="mt-0.5 text-xs text-muted">
                      Owner: {p.ownerName}
                      {p.ownerMobile ? ` · ${p.ownerMobile}` : ""}
                      {p.ownerEmail ? ` · ${p.ownerEmail}` : ""}
                    </p>
                  )}
                  {p.status === "REJECTED" && p.rejectionReason && <p className="mt-1 text-xs text-danger">Reason: {p.rejectionReason}</p>}

                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold">
                    {busy === p.id && <Loader2 className="h-4 w-4 animate-spin text-brand" />}
                    {canReview && p.status !== "PUBLISHED" && (
                      <button type="button" disabled={!!busy} onClick={() => approve(p)} className="inline-flex items-center gap-1 text-success">
                        <Check className="h-4 w-4" /> {asRequest ? "Request approval" : waiting ? "Approve" : "Publish"}
                      </button>
                    )}
                    {canReview && p.ownerName && p.status !== "REJECTED" && (
                      <button type="button" disabled={!!busy} onClick={() => reject(p)} className="inline-flex items-center gap-1 text-danger">
                        <X className="h-4 w-4" /> {asRequest ? "Request reject" : "Reject"}
                      </button>
                    )}
                    {p.status === "PUBLISHED" && (
                      <Link href={`/property/${p.slug}`} target="_blank" className="text-brand">
                        View
                      </Link>
                    )}
                    {isAdmin && p.status === "PUBLISHED" && (
                      <button type="button" disabled={!!busy} onClick={() => unpublish(p)} className="text-brand">
                        Unpublish
                      </button>
                    )}
                    {canDelete && (
                      <button type="button" disabled={!!busy} onClick={() => remove(p)} className="text-danger">
                        {isAdmin ? "Delete" : "Request delete"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminPropertiesPage() {
  return (
    <Suspense fallback={<p className="text-muted">Loading...</p>}>
      <ListingsInner />
    </Suspense>
  );
}
