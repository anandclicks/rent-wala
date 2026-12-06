"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, rupees } from "@/lib/client-api";

const LEAD_STEPS = ["NEW", "CALLED", "VISITED", "BOOKED", "CLOSED", "LOST"];

function Stat({ label, value, href, tone = "text-ink" }) {
  const body = (
    <>
      <p className={`text-2xl font-extrabold ${tone}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{label}</p>
    </>
  );
  return href ? (
    <Link href={href} className="card card-interactive block p-4">
      {body}
    </Link>
  ) : (
    <div className="card p-4">{body}</div>
  );
}

/** Admin dashboard: listings, owners, leads, paid owners and revenue at a glance. */
export default function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/admin/stats")
      .then((d) => setStats(d.stats))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="text-danger">{error}</p>;
  if (!stats) return <p className="text-muted">Loading...</p>;

  const { listings, owners, leads, revenue } = stats;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">Owner listings, leads and paid plans across the site.</p>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Needs attention</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Listings waiting for approval" value={listings.pending} href="/admin/properties?status=review" tone="text-brand" />
          <Stat label="Owners asking for paid plan" value={stats.paidRequests} href="/admin/leads" tone="text-brand" />
          <Stat label="New leads not assigned" value={leads.unassigned} href="/admin/inquiries?status=NEW&assigned=none" tone="text-brand" />
          <Stat label="Upcoming visits" value={stats.upcomingVisits} href="/admin/visits" tone="text-brand" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Listings and owners</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Owner listings" value={listings.total} href="/admin/properties" />
          <Stat label="Live" value={listings.live} href="/admin/properties?status=PUBLISHED" tone="text-success" />
          <Stat label="Owners" value={owners.total} href="/admin/owners" />
          <Stat label="Paid owners" value={owners.paid} href="/admin/leads" tone="text-success" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">
          Leads · {leads.total} total · {leads.newThisWeek} this week
        </h2>
        <div className="grid grid-cols-3 gap-3 md:grid-cols-6">
          {LEAD_STEPS.map((s) => (
            <Stat key={s} label={s.charAt(0) + s.slice(1).toLowerCase()} value={leads.byStatus[s] || 0} href={`/admin/inquiries?status=${s}`} />
          ))}
        </div>
      </section>

      {revenue && (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Revenue (payments recorded)</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="This month" value={rupees(revenue.thisMonth)} tone="text-success" />
            <Stat label="All time" value={rupees(revenue.total)} />
            <Stat label="Of which commission" value={rupees(revenue.commission)} href="/admin/bookings" />
            <Stat label="Active bookings" value={stats.bookings} href="/admin/bookings" />
          </div>
        </section>
      )}
    </div>
  );
}
