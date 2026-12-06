"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { can } from "@/lib/roles";
import { api, formatDate, rupees } from "@/lib/client-api";

const STATUSES = [
  ["PENDING", "Pending"],
  ["CONFIRMED", "Confirmed"],
  ["CANCELLED", "Cancelled"],
];

/** Bookings, their commission, and commission received. */
export default function AdminBookingsPage() {
  const { user } = useAuth();
  const editable = can(user?.role, "bookings:edit");
  const [bookings, setBookings] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    api("/api/admin/bookings")
      .then((d) => setBookings(d.bookings))
      .catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  const patch = async (b, body) => {
    setError("");
    try {
      await api(`/api/admin/bookings/${b.id}`, { method: "PATCH", body });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const recordPayment = (b) => {
    const due = Math.max(0, b.commissionAmount - b.commissionReceived);
    const amount = prompt(`Commission received for ${b.customerName} (₹)`, String(due || ""));
    if (!amount) return;
    const method = (prompt("How was it paid? CASH, UPI, BANK, CHEQUE or ONLINE", "UPI") || "UPI").toUpperCase();
    const reference = prompt("Reference / UTR (optional)", "") || undefined;
    patch(b, { payment: { amount, method, reference } });
  };

  const totals = (bookings || [])
    .filter((b) => b.status !== "CANCELLED")
    .reduce((t, b) => ({ due: t.due + b.commissionAmount, got: t.got + b.commissionReceived }), { due: 0, got: 0 });

  return (
    <div>
      <h1 className="text-2xl font-bold text-ink">Bookings</h1>
      <p className="mt-1 text-sm text-muted">
        Add bookings from a lead (Customer Leads → Add booking). Confirming a booking closes its lead. Commission defaults to the % in Settings.
      </p>
      {bookings && (
        <p className="mt-3 text-sm text-ink">
          Commission: <span className="font-bold">{rupees(totals.got)}</span> received of <span className="font-bold">{rupees(totals.due)}</span>
        </p>
      )}
      {error && <p className="mt-4 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      {!bookings ? (
        <p className="mt-8 text-muted">Loading...</p>
      ) : bookings.length === 0 ? (
        <p className="mt-8 text-muted">No bookings yet.</p>
      ) : (
        <div className="card mt-6 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line bg-surface text-xs uppercase tracking-wide text-muted">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Property</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Commission</th>
                <th className="px-4 py-3">Received</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-ink">{b.customerName}</p>
                    <p className="text-xs text-muted">
                      {b.customerMobile || ""} · {formatDate(b.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-ink">{b.property.title}</p>
                    <p className="text-xs text-muted">
                      {b.property.locality}, {b.property.city}
                      {b.property.plan === "PAID" ? " · paid plan" : ""}
                    </p>
                  </td>
                  <td className="px-4 py-3">{rupees(b.amount)}</td>
                  <td className="px-4 py-3">
                    {rupees(b.commissionAmount)} <span className="text-xs text-muted">({b.commissionPercent}%)</span>
                  </td>
                  <td className="px-4 py-3">
                    <p className={b.commissionReceived >= b.commissionAmount ? "text-success" : "text-ink"}>{rupees(b.commissionReceived)}</p>
                    {editable && b.status !== "CANCELLED" && (
                      <button type="button" onClick={() => recordPayment(b)} className="text-xs font-semibold text-brand">
                        + Record payment
                      </button>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <select value={b.status} disabled={!editable} onChange={(e) => patch(b, { status: e.target.value })} className="input h-9 text-sm" aria-label="Booking status">
                      {STATUSES.map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
