"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Clock, Eye, Loader2, LockKeyhole, LogOut, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import ListPropertyForm from "@/components/ListPropertyForm";
import PaidPlanOffer from "@/components/PaidPlanOffer";
import { confirmAction } from "@/components/ConfirmDialog";

const STATUS_LABEL = { REJECTED: "Rejected", DELISTED: "De-listed" };

/** "Post Property": owners sign in, then fill the listing form and see their own listings. */
export default function PostPropertyPanel() {
  const { user, ready, openAuth, logout } = useAuth();
  const [listings, setListings] = useState(null);

  const loadListings = useCallback(() => {
    fetch("/api/listings")
      .then((r) => r.json())
      .then((d) => setListings(d.listings || []))
      .catch(() => setListings([]));
  }, []);

  useEffect(() => {
    if (user) loadListings();
  }, [user, loadListings]);

  const remove = async (listing) => {
    const ok = await confirmAction({
      title: "Delete this listing?",
      message: `"${listing.title}" and its leads are deleted for good. This cannot be undone.`,
      confirmLabel: "Delete for good",
      tone: "danger",
    });
    if (!ok) return;
    await fetch(`/api/listings/${listing.id}`, { method: "DELETE" });
    loadListings();
  };

  if (!ready) {
    return (
      <div className="card flex min-h-[320px] items-center justify-center gap-2 text-sm text-muted shadow-card">
        <Loader2 className="h-5 w-5 animate-spin text-brand" />
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="card p-8 text-center shadow-card sm:p-10">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-light text-brand">
          <LockKeyhole className="h-6 w-6" />
        </span>
        <h2 className="mt-5 text-xl font-bold text-ink sm:text-2xl">
          Sign in to post your property
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Create a free owner account with your name, mobile number and email
          (the OTP comes to your email). Then list your property, upload photos
          and track it here.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuth("signup")}
            className="btn btn-primary"
          >
            Create account
          </button>
          <button
            type="button"
            onClick={() => openAuth("signin")}
            className="btn btn-outline"
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white px-4 py-3 text-sm">
        <p className="min-w-0 truncate text-muted">
          Signed in as{" "}
          <span className="font-semibold text-ink">
            {user.name || user.email}
          </span>
        </p>
        <button
          type="button"
          onClick={logout}
          className="flex shrink-0 items-center gap-1 font-semibold text-brand"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>

      <ListPropertyForm key={user.id} user={user} onSubmitted={loadListings} />

      <section className="card p-5 shadow-card sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-ink">My listings</h2>
          <Link href="/owner" className="text-sm font-semibold text-brand">
            Open owner dashboard →
          </Link>
        </div>
        {listings === null ? (
          <p className="mt-3 text-sm text-muted">Loading...</p>
        ) : listings.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            You haven&apos;t posted a property yet.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {listings.map((l) => {
              const live = l.status === "PUBLISHED";
              return (
                <li key={l.id} className="flex items-center gap-3 py-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={l.images?.[0] || "/logo-brand-v3.png"}
                    alt=""
                    className="h-14 w-20 shrink-0 rounded-lg border border-line object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {l.title}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {l.locality}, {l.city} ·{" "}
                      {l.category === "PG" ? "from " : ""}₹{" "}
                      {l.price.toLocaleString("en-IN")}
                      {l.listingType === "RENT" ? "/month" : ""}
                      {l.totalBeds
                        ? ` · ${l.totalRooms} rooms, ${l.totalBeds} beds`
                        : ""}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          live
                            ? "bg-success/10 text-success"
                            : "bg-brand-soft text-brand-dark"
                        }`}
                      >
                        {live ? (
                          <Eye className="h-3 w-3" />
                        ) : (
                          <Clock className="h-3 w-3" />
                        )}
                        {live ? "Live" : STATUS_LABEL[l.status] || "Under review"}
                      </span>
                      <PaidPlanOffer
                        listing={l}
                        compact
                        onChange={loadListings}
                      />
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {live && (
                      <Link
                        href={`/property/${l.slug}`}
                        className="rounded-lg px-2 py-1.5 text-xs font-semibold text-brand hover:bg-brand-soft"
                      >
                        View
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(l)}
                      aria-label={`Remove ${l.title}`}
                      className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
