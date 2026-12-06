"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Ban, Mail, Phone, Search } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { can } from "@/lib/roles";
import { api, formatDate } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";

const STATUS_LABEL = { PUBLISHED: "Live", PENDING: "Waiting", DRAFT: "Waiting", REJECTED: "Rejected", DELISTED: "De-listed" };

/** Owner accounts: verify, block, and see their properties. */
export default function AdminOwnersPage() {
  const { user } = useAuth();
  const editable = can(user?.role, "owners:edit");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [owners, setOwners] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api(`/api/admin/owners${search ? `?q=${encodeURIComponent(search)}` : ""}`)
      .then((d) => setOwners(d.owners))
      .catch((err) => setError(err.message));
  }, [search]);
  useEffect(load, [load]);

  const patch = async (o, body, ask) => {
    if (ask && !(await confirmAction(ask))) return;
    setError("");
    try {
      await api(`/api/admin/owners/${o.id}`, { method: "PATCH", body });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-ink">Owners {owners && <span className="text-muted">({owners.length})</span>}</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setOwners(null);
            setSearch(q.trim());
          }}
          className="relative w-full sm:w-72"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, mobile" className="input h-10 pl-9 text-sm" />
        </form>
      </div>
      <p className="mt-1 text-sm text-muted">Verify owners after checking their documents. Blocking an owner signs them out and takes their listings off the site.</p>
      {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}

      {!owners ? (
        <p className="mt-8 text-muted">Loading...</p>
      ) : owners.length === 0 ? (
        <p className="mt-8 text-muted">No owners found.</p>
      ) : (
        <div className="mt-6 space-y-3">
          {owners.map((o) => (
            <section key={o.id} className={`card overflow-hidden ${o.blocked ? "opacity-70" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-surface px-4 py-3">
                <div>
                  <p className="flex flex-wrap items-center gap-2 font-bold text-ink">
                    {o.name || "Unnamed owner"}
                    {o.ownerVerified && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-[11px] text-success">
                        <BadgeCheck className="h-3.5 w-3.5" /> Verified
                      </span>
                    )}
                    {o.blocked && <span className="rounded-full bg-danger/10 px-2 py-0.5 text-[11px] text-danger">Blocked</span>}
                    {o.source === "import" && <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-muted ring-1 ring-line">Imported · not signed up</span>}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {o.mobile && (
                      <a href={`tel:+91${o.mobile}`} className="link">
                        <Phone className="h-3.5 w-3.5" /> +91 {o.mobile}
                      </a>
                    )}
                    {o.email && (
                      <a href={`mailto:${o.email}`} className="link">
                        <Mail className="h-3.5 w-3.5" /> {o.email}
                      </a>
                    )}
                    <span className="text-xs text-muted">Joined {formatDate(o.createdAt)}</span>
                  </div>
                </div>
                {editable && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() =>
                        patch(
                          o,
                          { ownerVerified: !o.ownerVerified },
                          o.ownerVerified
                            ? {
                                title: "Remove the verified badge?",
                                message: `${o.name || "This owner"} will no longer show as a verified owner.`,
                                confirmLabel: "Remove badge",
                                tone: "danger",
                              }
                            : {
                                title: "Mark this owner as verified?",
                                message: `Do this only after checking ${o.name || "the owner"}'s documents. Customers see a verified badge.`,
                                confirmLabel: "Verify owner",
                              }
                        )
                      } className="btn btn-outline btn-sm">
                      <BadgeCheck className="h-4 w-4" /> {o.ownerVerified ? "Remove verified" : "Verify"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        patch(
                          o,
                          { blocked: !o.blocked },
                          o.blocked
                            ? {
                                title: "Unblock this owner?",
                                message: `${o.name || "The owner"} can sign in again and their live listings come back on the site.`,
                                confirmLabel: "Unblock",
                              }
                            : {
                                title: "Block this owner?",
                                message: `${o.name || "The owner"} is signed out, cannot sign in, and all their listings leave the site.`,
                                confirmLabel: "Block owner",
                                tone: "danger",
                              }
                        )
                      }
                      className={`btn btn-sm ${o.blocked ? "btn-outline" : "btn-outline text-danger"}`}
                    >
                      <Ban className="h-4 w-4" /> {o.blocked ? "Unblock" : "Block"}
                    </button>
                  </div>
                )}
              </div>
              {o.properties.length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted">No properties.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {o.properties.map((p) => (
                    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                      <span className="min-w-0">
                        {p.status === "PUBLISHED" ? (
                          <Link href={`/property/${p.slug}`} target="_blank" className="font-semibold text-brand">
                            {p.title}
                          </Link>
                        ) : (
                          <span className="font-semibold text-ink">{p.title}</span>
                        )}
                        <span className="text-muted">
                          {" "}
                          · {p.locality}, {p.city}
                        </span>
                      </span>
                      <span className="flex flex-wrap gap-2 text-xs text-muted">
                        <span className="chip">{STATUS_LABEL[p.status] || p.status}</span>
                        <span className="chip">{p.planActive ? `Paid till ${formatDate(p.planExpiresAt)}` : p.plan === "PAID_REQUESTED" ? "Wants paid" : "Free"}</span>
                        <span className="chip">{p.leadCount} leads</span>
                        {p.totalBeds ? <span className="chip">{p.availableBeds != null ? `${p.totalBeds - p.availableBeds}/${p.totalBeds} beds filled` : `${p.totalBeds} beds`}</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
