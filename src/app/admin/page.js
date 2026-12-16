"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, rupees } from "@/lib/client-api";
import { useAuth } from "@/components/AuthProvider";
import { can, isSuperAdmin, ROLE_LABELS } from "@/lib/roles";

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
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api("/api/admin/stats")
      .then((d) => setStats(d.stats))
      .catch((err) => setError(err.message));
  }, []);

  if (error) return <p className="text-danger">{error}</p>;
  if (!stats) return <p className="text-muted">Loading...</p>;

  const { listings, owners, leads, revenue, inventory, ownerEarnings } = stats;
  const role = user?.role;
  const seesLeads = can(role, "leads:view");
  const seesOwners = can(role, "owners:view");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-ink">Dashboard</h1>
        <p className="mt-1 text-sm text-muted">{ROLE_LABELS[role]} panel{isSuperAdmin(role) ? " · everything in one place" : ""}.</p>
      </div>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Needs attention</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Listings waiting for approval" value={listings.pending} href="/admin/properties?status=review" tone="text-brand" />
          {can(role, "approvals:decide") && (
            <Stat label="Requests waiting for your OK" value={stats.pendingApprovals} href="/admin/approvals" tone="text-brand" />
          )}
          {seesOwners && <Stat label="Owners asking for paid plan" value={stats.paidRequests} href="/admin/leads" tone="text-brand" />}
          {seesLeads && <Stat label="New leads not assigned" value={leads.unassigned} href="/admin/inquiries?status=NEW&assigned=none" tone="text-brand" />}
          {seesLeads && <Stat label="Upcoming visits" value={stats.upcomingVisits} href="/admin/visits" tone="text-brand" />}
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Listings and owners</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Owner listings" value={listings.total} href="/admin/properties" />
          <Stat label="Live" value={listings.live} href="/admin/properties?status=PUBLISHED" tone="text-success" />
          {seesOwners && <Stat label="Owners" value={owners.total} href="/admin/owners" />}
          {seesOwners && <Stat label="Paid owners" value={owners.paid} href="/admin/leads" tone="text-success" />}
        </div>
      </section>

      {seesLeads && (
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
      )}

      {inventory && (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Rooms and beds (live listings)</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Total rooms" value={inventory.totalRooms} href="/admin/inventory" />
            <Stat label="Vacant rooms" value={inventory.vacantRooms} href="/admin/inventory" tone="text-brand" />
            <Stat label="Occupied rooms" value={inventory.occupiedRooms} href="/admin/inventory" tone="text-success" />
            <Stat label="Total beds" value={inventory.totalBeds} href="/admin/inventory" />
            <Stat label="Vacant beds" value={inventory.vacantBeds} href="/admin/inventory" tone="text-brand" />
            <Stat label="Occupied beds" value={inventory.occupiedBeds} href="/admin/inventory" tone="text-success" />
          </div>
        </section>
      )}

      {ownerEarnings && (
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">Owner earnings (from bookings)</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Total booked" value={rupees(ownerEarnings.booked)} href="/admin/earnings" />
            <Stat label="Owners earned (received)" value={rupees(ownerEarnings.received)} href="/admin/earnings" tone="text-success" />
            <Stat label="Due from customers" value={rupees(ownerEarnings.due)} href="/admin/earnings" tone="text-danger" />
          </div>
        </section>
      )}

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
