"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { api, formatDate, rupees } from "@/lib/client-api";
import { confirmAction } from "@/components/ConfirmDialog";
import { can } from "@/lib/roles";

function Stat({ label, value, tone = "text-ink" }) {
  return (
    <div className="card p-4">
      <p className={`text-2xl font-extrabold ${tone}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{label}</p>
    </div>
  );
}

/**
 * Owner earnings and dues. A booking is the rent a customer agreed to pay the owner; payments
 * recorded against it are "received", the rest is "due" from the customer.
 */
export default function EarningsPage() {
  const { user } = useAuth();
  const canPay = can(user?.role, "payments:edit");
  const canBook = can(user?.role, "bookings:edit");
  const [data, setData] = useState(null);
  const [open, setOpen] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(() => {
    api("/api/admin/earnings")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const recordPayment = async (b) => {
    const v = await confirmAction({
      title: "Record rent received",
      message: `${b.customerName} · ${b.property}. Due now: ${rupees(b.due)}.`,
      fields: [
        { name: "amount", label: "Amount received (₹)", type: "number", required: true, defaultValue: String(b.due) },
        { name: "method", label: "Method", type: "select", options: ["CASH", "UPI", "BANK", "CHEQUE", "ONLINE"], defaultValue: "UPI" },
        { name: "reference", label: "Reference (optional)" },
      ],
      confirmLabel: "Save payment",
    });
    if (!v) return;
    setError("");
    try {
      await api("/api/admin/earnings/payment", {
        method: "POST",
        body: { bookingId: b.id, amount: Number(v.amount), method: v.method || "UPI", reference: v.reference || undefined },
      });
      setNotice("Payment recorded.");
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  const addBooking = async () => {
    let list = [];
    try {
      list = (await api("/api/admin/properties?status=PUBLISHED")).properties;
    } catch (e) {
      setError(e.message);
      return;
    }
    const v = await confirmAction({
      title: "Add booking (rent a customer owes an owner)",
      fields: [
        { name: "propertyId", label: "Property", type: "select", options: list.map((p) => ({ value: p.id, label: `${p.title} (${p.locality})` })), defaultValue: list[0]?.id || "", required: true },
        { name: "customerName", label: "Customer name", required: true },
        { name: "customerMobile", label: "Customer mobile (optional)" },
        { name: "amount", label: "Rent / booking amount (₹)", type: "number", required: true },
      ],
      confirmLabel: "Add booking",
    });
    if (!v) return;
    setError("");
    try {
      await api("/api/admin/bookings", {
        method: "POST",
        body: {
          propertyId: v.propertyId,
          customerName: v.customerName,
          customerMobile: v.customerMobile || "",
          amount: Number(v.amount),
          status: "CONFIRMED",
        },
      });
      setNotice("Booking added.");
      load();
    } catch (e) {
      setError(e.message);
    }
  };

  if (!data && !error) return <p className="text-muted">Loading...</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-ink">Owner Earnings</h1>
          <p className="mt-1 text-sm text-muted">What each owner has earned and what customers still owe them.</p>
        </div>
        {canBook && (
          <button type="button" onClick={addBooking} className="btn btn-primary">
            + Add booking
          </button>
        )}
      </div>
      {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
      {notice && <p className="rounded-lg bg-success/10 px-3 py-2 text-sm font-medium text-success">{notice}</p>}

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Total booked" value={rupees(data.totals.booked)} />
            <Stat label="Owners earned (received)" value={rupees(data.totals.received)} tone="text-success" />
            <Stat label="Due from customers" value={rupees(data.totals.due)} tone="text-danger" />
          </div>

          {data.owners.length === 0 ? (
            <p className="text-muted">No bookings yet. Add a booking to start tracking an owner&apos;s earnings.</p>
          ) : (
            <div className="space-y-3">
              {data.owners.map((o) => (
                <div key={o.key} className="card overflow-hidden">
                  <button type="button" onClick={() => setOpen((x) => ({ ...x, [o.key]: !x[o.key] }))} className="flex w-full flex-wrap items-center gap-3 p-4 text-left">
                    {open[o.key] ? <ChevronDown className="h-4 w-4 text-muted" /> : <ChevronRight className="h-4 w-4 text-muted" />}
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-ink">{o.ownerName}</span>
                      <span className="block text-xs text-muted">
                        {o.ownerMobile} · {o.bookings.length} booking{o.bookings.length === 1 ? "" : "s"}
                      </span>
                    </span>
                    <span className="text-sm text-ink">Booked {rupees(o.booked)}</span>
                    <span className="text-sm font-semibold text-success">Earned {rupees(o.received)}</span>
                    <span className={`text-sm font-semibold ${o.due > 0 ? "text-danger" : "text-muted"}`}>Due {rupees(o.due)}</span>
                  </button>
                  {open[o.key] && (
                    <div className="divide-y divide-line border-t border-line bg-surface/40">
                      {o.bookings.map((b) => (
                        <div key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-ink">
                              {b.customerName}
                              {b.customerMobile ? ` · ${b.customerMobile}` : ""}
                            </p>
                            <p className="text-xs text-muted">
                              {b.property} · {formatDate(b.createdAt)}
                            </p>
                            {b.payments.length > 0 && (
                              <p className="text-xs text-muted">
                                {b.payments.map((p, i) => (
                                  <Fragment key={p.id}>
                                    {i > 0 ? " · " : ""}
                                    {rupees(p.amount)} {p.method.toLowerCase()} ({formatDate(p.receivedAt)})
                                  </Fragment>
                                ))}
                              </p>
                            )}
                          </div>
                          <span className="text-ink">{rupees(b.amount)}</span>
                          <span className="text-success">got {rupees(b.received)}</span>
                          <span className={b.due > 0 ? "font-semibold text-danger" : "text-muted"}>due {rupees(b.due)}</span>
                          {canPay && b.due > 0 && (
                            <button type="button" onClick={() => recordPayment(b)} className="font-semibold text-brand">
                              Record payment
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
